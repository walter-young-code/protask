package com.protask.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.protask.common.BusinessException;
import com.protask.common.MessageUtil;
import com.protask.common.PasswordStrengthValidator;
import com.protask.common.ResultCode;
import com.protask.dto.AdminUserImportErrorVO;
import com.protask.dto.AdminUserImportResultVO;
import com.protask.entity.Team;
import com.protask.entity.User;
import com.protask.mapper.TeamMapper;
import com.protask.mapper.UserMapper;
import com.protask.permission.PermissionService;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 账号批量导入：Excel(.xlsx) 模板下载与导入。
 * 导入创建的角色恒为普通用户（user），管理员只能在后台「新建用户」中逐个创建；
 * 所有行校验通过后才写库（任一行错误则整体不导入），新账号首次登录必须修改密码。
 */
@Service
@RequiredArgsConstructor
public class AdminUserImportService {

    /** 上传文件上限 5MB */
    private static final long MAX_FILE_SIZE = 5L * 1024 * 1024;

    /** 单次导入最大行数（不含表头） */
    private static final int MAX_ROWS = 500;

    private static final int MAX_NAME_LENGTH = 50;
    private static final int MAX_EMAIL_LENGTH = 100;

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9_]+$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    /** 导入只允许普通用户；兼容中英文写法 */
    private static final Set<String> USER_ROLE_ALIASES = Set.of("user", "普通用户");

    private static final String TEMPLATE_SHEET = "Users";
    private static final String GUIDE_SHEET = "说明";

    private final UserMapper userMapper;
    private final TeamMapper teamMapper;
    private final PasswordEncoder passwordEncoder;
    private final PermissionService permissionService;
    private final DefaultPasswordService defaultPasswordService;

    /** 生成导入模板：第一行为表头，第二个 sheet 为填写说明与示例（示例仅作说明，不写入 Users） */
    public byte[] importTemplate(Long operatorId) {
        requireAdmin(operatorId);
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet(TEMPLATE_SHEET);
            CellStyle headerStyle = wb.createCellStyle();
            Font bold = wb.createFont();
            bold.setBold(true);
            headerStyle.setFont(bold);

            String[] headers = {"用户名*", "名", "姓", "昵称", "邮箱*", "团队", "初始密码"};
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = header.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
                sheet.setColumnWidth(i, (i == 4 ? 26 : 16) * 256);
            }
            sheet.createFreezePane(0, 1);

            Sheet guide = wb.createSheet(GUIDE_SHEET);
            String[] lines = {
                    "填写说明",
                    "1. 仅支持 .xlsx，单次最多 " + MAX_ROWS + " 行，文件不超过 5MB。",
                    "2. 用户名、邮箱必填；用户名 3-50 位，仅字母/数字/下划线；邮箱需唯一（未注销账号内）。",
                    "3. 初始密码留空时使用管理后台设置的默认密码；填写时必须满足强度要求（至少 8 位，含 3 类字符）。",
                    "4. 团队填写团队名称（需已存在），留空表示不归属团队。",
                    "5. 导入的账号一律为普通用户，且首次登录必须修改密码；管理员请在「新建用户」中创建。",
                    "6. 任一行校验失败则整体不导入，请按错误提示修正后重新上传。",
                    "",
                    "示例行：alice | 三 | 张 | 爱丽丝 | alice@example.com | 研发组 | （留空使用默认密码）",
                    "",
                    "Notes",
                    "1. Only .xlsx is supported; max " + MAX_ROWS + " rows and 5MB per file.",
                    "2. Username and email are required. Username: 3-50 chars, letters/digits/underscore only.",
                    "3. Leave the password blank to use the default password configured in the admin console.",
                    "4. Imported accounts are always regular users and must change password after first sign-in.",
            };
            for (int i = 0; i < lines.length; i++) {
                guide.createRow(i).createCell(0).setCellValue(lines[i]);
            }
            guide.setColumnWidth(0, 120 * 256);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new BusinessException(ResultCode.INTERNAL_ERROR, "excel.exportFailed");
        }
    }

    /** 导入账号：全部行校验通过后写入，任一行错误则返回逐行错误且不写库 */
    @Transactional(rollbackFor = Exception.class)
    public AdminUserImportResultVO importUsers(Long operatorId, MultipartFile file) {
        requireAdmin(operatorId);
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "excel.emptyFile");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "admin.import.fileTooLarge");
        }
        AdminUserImportResultVO result = new AdminUserImportResultVO();
        List<ParsedRow> rows = new ArrayList<>();
        DataFormatter formatter = new DataFormatter();
        try (Workbook wb = WorkbookFactory.create(file.getInputStream())) {
            Sheet sheet = wb.getSheet(TEMPLATE_SHEET);
            if (sheet == null) {
                sheet = wb.getSheetAt(0);
            }
            Row headerRow = sheet.getRow(sheet.getFirstRowNum());
            if (headerRow == null) {
                throw new BusinessException(ResultCode.BAD_REQUEST, "excel.emptyFile");
            }
            Map<Col, Integer> colIndex = resolveColumns(headerRow, formatter);
            int headerNo = headerRow.getRowNum() + 1;
            if (!colIndex.containsKey(Col.USERNAME)) {
                error(result, headerNo, "admin.import.usernameColumnMissing");
            }
            if (!colIndex.containsKey(Col.EMAIL)) {
                error(result, headerNo, "admin.import.emailColumnMissing");
            }
            if (!result.getErrors().isEmpty()) {
                return result;
            }
            for (int r = headerRow.getRowNum() + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) {
                    continue;
                }
                ParsedRow parsed = new ParsedRow(r + 1,
                        cell(formatter, row, colIndex.get(Col.USERNAME)),
                        cell(formatter, row, colIndex.get(Col.FIRST_NAME)),
                        cell(formatter, row, colIndex.get(Col.LAST_NAME)),
                        cell(formatter, row, colIndex.get(Col.NICKNAME)),
                        cell(formatter, row, colIndex.get(Col.EMAIL)),
                        cell(formatter, row, colIndex.get(Col.TEAM)),
                        cell(formatter, row, colIndex.get(Col.PASSWORD)),
                        cell(formatter, row, colIndex.get(Col.ROLE)));
                if (parsed.isBlank()) {
                    continue;
                }
                rows.add(parsed);
            }
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "excel.parseFailed");
        }

        if (rows.isEmpty()) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "excel.emptyFile");
        }
        if (rows.size() > MAX_ROWS) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "excel.rowLimit", MAX_ROWS);
        }

        Map<String, Long> teamIds = teamNameToId();
        Set<String> existingUsernames = existingUsernames(rows);
        Set<String> existingEmails = existingEmails(rows);
        String defaultHash = defaultPasswordService.findHash();
        validateRows(rows, teamIds, existingUsernames, existingEmails, defaultHash, result);
        if (!result.getErrors().isEmpty()) {
            return result;
        }

        for (ParsedRow row : rows) {
            userMapper.insert(toUser(row, teamIds, defaultHash));
        }
        result.setCreated(rows.size());
        return result;
    }

    // ---------- 校验 ----------

    private void validateRows(List<ParsedRow> rows, Map<String, Long> teamIds,
                              Set<String> existingUsernames, Set<String> existingEmails,
                              String defaultHash, AdminUserImportResultVO result) {
        Set<String> seenUsernames = new HashSet<>();
        Set<String> seenEmails = new HashSet<>();
        for (ParsedRow row : rows) {
            String username = row.username();
            if (!StringUtils.hasText(username)) {
                error(result, row.rowNo(), "admin.import.usernameRequired");
            } else {
                if (username.length() < 3 || username.length() > 50 || !USERNAME_PATTERN.matcher(username).matches()) {
                    error(result, row.rowNo(), "admin.import.usernameInvalid");
                }
                if (!seenUsernames.add(username.toLowerCase(Locale.ROOT))) {
                    error(result, row.rowNo(), "admin.import.usernameDuplicateFile", username);
                } else if (existingUsernames.contains(username.toLowerCase(Locale.ROOT))) {
                    error(result, row.rowNo(), "auth.username.exists");
                }
            }

            String email = row.email();
            if (!StringUtils.hasText(email)) {
                error(result, row.rowNo(), "admin.import.emailRequired");
            } else if (email.length() > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.matcher(email).matches()) {
                error(result, row.rowNo(), "admin.import.emailInvalid", email);
            } else if (!seenEmails.add(email.toLowerCase(Locale.ROOT))) {
                error(result, row.rowNo(), "admin.import.emailDuplicateFile", email);
            } else if (existingEmails.contains(email.toLowerCase(Locale.ROOT))) {
                error(result, row.rowNo(), "admin.import.emailExists", email);
            }

            if (row.firstName().length() > MAX_NAME_LENGTH || row.lastName().length() > MAX_NAME_LENGTH
                    || row.nickname().length() > MAX_NAME_LENGTH) {
                error(result, row.rowNo(), "admin.import.nameTooLong", MAX_NAME_LENGTH);
            }

            String role = row.role();
            if (StringUtils.hasText(role) && !USER_ROLE_ALIASES.contains(role.toLowerCase(Locale.ROOT))) {
                error(result, row.rowNo(), "admin.import.adminNotAllowed");
            }

            if (StringUtils.hasText(row.teamName()) && !teamIds.containsKey(row.teamName())) {
                error(result, row.rowNo(), "admin.import.teamNotFound", row.teamName());
            }

            if (!StringUtils.hasText(row.password())) {
                if (defaultHash == null) {
                    error(result, row.rowNo(), "admin.import.defaultPasswordMissing");
                }
            } else {
                try {
                    PasswordStrengthValidator.validate(row.password());
                } catch (BusinessException e) {
                    error(result, row.rowNo(), e.getMessageKey());
                }
            }
        }
    }

    // ---------- 数据准备 ----------

    /** 表头 -> 列索引（支持中英文表头；未知列忽略） */
    private Map<Col, Integer> resolveColumns(Row headerRow, DataFormatter formatter) {
        Map<Col, Integer> colIndex = new EnumMap<>(Col.class);
        for (Cell cell : headerRow) {
            String header = formatter.formatCellValue(cell);
            Col col = Col.resolve(header);
            if (col != null) {
                colIndex.putIfAbsent(col, cell.getColumnIndex());
            }
        }
        return colIndex;
    }

    private static String cell(DataFormatter formatter, Row row, Integer index) {
        if (index == null) {
            return "";
        }
        Cell cell = row.getCell(index);
        return cell == null ? "" : formatter.formatCellValue(cell).trim();
    }

    private Map<String, Long> teamNameToId() {
        Map<String, Long> map = new HashMap<>();
        for (Team team : teamMapper.selectList(null)) {
            map.putIfAbsent(team.getName(), team.getId());
        }
        return map;
    }

    /** 文件内用户名对应的已存在账号（含已注销账号，用户名唯一键仍占用） */
    private Set<String> existingUsernames(List<ParsedRow> rows) {
        List<String> usernames = rows.stream().map(ParsedRow::username)
                .filter(StringUtils::hasText).toList();
        if (usernames.isEmpty()) {
            return Set.of();
        }
        Set<String> existing = new HashSet<>();
        for (User user : userMapper.selectList(new LambdaQueryWrapper<User>()
                .select(User::getUsername).in(User::getUsername, usernames))) {
            existing.add(user.getUsername().toLowerCase(Locale.ROOT));
        }
        return existing;
    }

    /** 文件内邮箱对应的未注销账号 */
    private Set<String> existingEmails(List<ParsedRow> rows) {
        List<String> emails = rows.stream().map(ParsedRow::email)
                .filter(StringUtils::hasText).toList();
        if (emails.isEmpty()) {
            return Set.of();
        }
        Set<String> existing = new HashSet<>();
        for (User user : userMapper.selectList(new LambdaQueryWrapper<User>()
                .select(User::getEmail).isNull(User::getDeletedAt).in(User::getEmail, emails))) {
            if (StringUtils.hasText(user.getEmail())) {
                existing.add(user.getEmail().toLowerCase(Locale.ROOT));
            }
        }
        return existing;
    }

    private User toUser(ParsedRow row, Map<String, Long> teamIds, String defaultHash) {
        User user = new User();
        user.setUsername(row.username());
        user.setPassword(StringUtils.hasText(row.password())
                ? passwordEncoder.encode(row.password()) : defaultHash);
        user.setNickname(StringUtils.hasText(row.nickname()) ? row.nickname() : row.username());
        user.setFirstName(StringUtils.hasText(row.firstName()) ? row.firstName() : null);
        user.setLastName(StringUtils.hasText(row.lastName()) ? row.lastName() : null);
        user.setEmail(row.email());
        // 导入通道不生成管理员
        user.setRole("user");
        user.setStatus(1);
        user.setTeamId(teamIds.get(row.teamName()));
        user.setMustChangePassword(true);
        return user;
    }

    private void requireAdmin(Long operatorId) {
        if (!permissionService.isSystemAdmin(operatorId)) {
            throw new BusinessException(ResultCode.FORBIDDEN, "admin.permissionDenied");
        }
    }

    private void error(AdminUserImportResultVO result, int row, String messageKey, Object... args) {
        result.getErrors().add(new AdminUserImportErrorVO(row, MessageUtil.get(messageKey, args)));
    }

    /** 导入列定义：按表头名称解析，未知表头忽略 */
    private enum Col {
        USERNAME("用户名", "username", "登录名"),
        FIRST_NAME("名", "first name", "firstname"),
        LAST_NAME("姓", "last name", "lastname"),
        NICKNAME("昵称", "nickname"),
        EMAIL("邮箱", "email"),
        TEAM("团队", "team"),
        PASSWORD("初始密码", "密码", "initial password", "initialpassword", "password"),
        ROLE("角色", "role");

        private final Set<String> aliases;

        Col(String... aliases) {
            this.aliases = Set.of(aliases);
        }

        /** 归一化表头（去括号内容/空格/星号/大小写）后精确匹配别名 */
        static Col resolve(String header) {
            String normalized = normalize(header);
            if (normalized.isEmpty()) {
                return null;
            }
            for (Col col : values()) {
                for (String alias : col.aliases) {
                    if (normalize(alias).equals(normalized)) {
                        return col;
                    }
                }
            }
            return null;
        }

        private static String normalize(String header) {
            if (header == null) {
                return "";
            }
            String text = header.replace('（', '(').replace('）', ')');
            int paren = text.indexOf('(');
            if (paren > 0) {
                text = text.substring(0, paren);
            }
            return text.replaceAll("[\\s*]", "").toLowerCase(Locale.ROOT);
        }
    }

    /** 解析后的一行数据（字段均已 trim，非空字段不会为 null） */
    private record ParsedRow(int rowNo, String username, String firstName, String lastName,
                             String nickname, String email, String teamName,
                             String password, String role) {

        boolean isBlank() {
            return !StringUtils.hasText(username) && !StringUtils.hasText(firstName)
                    && !StringUtils.hasText(lastName) && !StringUtils.hasText(nickname)
                    && !StringUtils.hasText(email) && !StringUtils.hasText(teamName)
                    && !StringUtils.hasText(password) && !StringUtils.hasText(role);
        }
    }
}
