package com.protask.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.protask.common.BusinessException;
import com.protask.dto.AdminUserImportResultVO;
import com.protask.entity.Team;
import com.protask.entity.User;
import com.protask.mapper.TeamMapper;
import com.protask.mapper.UserMapper;
import com.protask.permission.PermissionService;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.io.ByteArrayOutputStream;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * AdminUserImportService 单元测试：导入仅创建普通用户、逐行校验与默认密码回退。
 */
@ExtendWith(MockitoExtension.class)
class AdminUserImportServiceTest {

    private static final Long ADMIN_ID = 1L;
    private static final String DEFAULT_HASH = "$2a$10$defaulthash";

    @Mock
    private UserMapper userMapper;

    @Mock
    private TeamMapper teamMapper;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private PermissionService permissionService;

    @Mock
    private DefaultPasswordService defaultPasswordService;

    private AdminUserImportService service;

    /** 纯 Mockito 环境缺少 MyBatis-Plus 容器，需手动初始化实体元数据供 lambda 列解析使用 */
    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(new MybatisConfiguration(), ""), User.class);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(new MybatisConfiguration(), ""), Team.class);
    }

    @BeforeEach
    void setUp() {
        service = new AdminUserImportService(userMapper, teamMapper, passwordEncoder,
                permissionService, defaultPasswordService);
    }

    private MockMultipartFile workbook(String[] headers, String[][] rows) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Users");
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            for (int r = 0; r < rows.length; r++) {
                Row row = sheet.createRow(r + 1);
                for (int c = 0; c < rows[r].length; c++) {
                    row.createCell(c).setCellValue(rows[r][c]);
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return new MockMultipartFile("file", "users.xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", out.toByteArray());
        }
    }

    private static final String[] HEADERS = {"用户名", "名", "姓", "昵称", "邮箱", "团队", "初始密码"};

    @Test
    void importCreatesRegularUsersWithDefaultPasswordAndTeam() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(DEFAULT_HASH);
        Team team = new Team();
        team.setId(5L);
        team.setName("研发组");
        when(teamMapper.selectList(any())).thenReturn(List.of(team));

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(HEADERS, new String[][]{
                {"alice", "三", "张", "爱丽丝", "alice@example.com", "研发组", ""},
                {"bob", "", "", "", "bob@example.com", "", ""},
        }));

        assertEquals(2, result.getCreated());
        assertTrue(result.getErrors().isEmpty());
        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userMapper, org.mockito.Mockito.times(2)).insert(captor.capture());
        List<User> inserted = captor.getAllValues();
        inserted.forEach(user -> {
            // 导入通道不生成管理员
            assertEquals("user", user.getRole());
            assertEquals(1, user.getStatus());
            assertEquals(DEFAULT_HASH, user.getPassword());
            assertTrue(user.getMustChangePassword());
        });
        assertEquals(5L, inserted.get(0).getTeamId());
        assertEquals("bob", inserted.get(1).getNickname());
    }

    @Test
    void importRejectsAdministratorRole() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(DEFAULT_HASH);
        String[] headers = {"用户名", "名", "姓", "昵称", "邮箱", "团队", "初始密码", "角色"};

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(headers, new String[][]{
                {"alice", "", "", "", "alice@example.com", "", "", "admin"},
        }));

        assertEquals(0, result.getCreated());
        assertEquals(1, result.getErrors().size());
        assertTrue(result.getErrors().get(0).getMessage().contains("admin.import.adminNotAllowed"));
        verify(userMapper, never()).insert(any(User.class));
    }

    @Test
    void importRejectsDuplicateUsernameInFile() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(DEFAULT_HASH);

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(HEADERS, new String[][]{
                {"alice", "", "", "", "alice@example.com", "", ""},
                {"alice", "", "", "", "alice2@example.com", "", ""},
        }));

        assertEquals(0, result.getCreated());
        assertTrue(result.getErrors().stream()
                .anyMatch(e -> e.getMessage().contains("admin.import.usernameDuplicateFile")));
        verify(userMapper, never()).insert(any(User.class));
    }

    @Test
    void importRequiresDefaultPasswordWhenRowPasswordBlank() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(null);

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(HEADERS, new String[][]{
                {"alice", "", "", "", "alice@example.com", "", ""},
        }));

        assertEquals(0, result.getCreated());
        assertTrue(result.getErrors().stream()
                .anyMatch(e -> e.getMessage().contains("admin.import.defaultPasswordMissing")));
    }

    @Test
    void importRejectsExistingUsername() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(DEFAULT_HASH);
        User existing = new User();
        existing.setUsername("alice");
        // 第一次查询为用户名集合，第二次为邮箱集合
        when(userMapper.selectList(any())).thenReturn(List.of(existing), List.of());

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(HEADERS, new String[][]{
                {"alice", "", "", "", "alice@example.com", "", ""},
        }));

        assertEquals(0, result.getCreated());
        assertTrue(result.getErrors().stream()
                .anyMatch(e -> e.getMessage().contains("auth.username.exists")));
    }

    @Test
    void importRejectsUnknownTeam() throws Exception {
        when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
        when(defaultPasswordService.findHash()).thenReturn(DEFAULT_HASH);
        when(teamMapper.selectList(any())).thenReturn(List.of());

        AdminUserImportResultVO result = service.importUsers(ADMIN_ID, workbook(HEADERS, new String[][]{
                {"alice", "", "", "", "alice@example.com", "不存在的团队", ""},
        }));

        assertEquals(0, result.getCreated());
        assertTrue(result.getErrors().stream()
                .anyMatch(e -> e.getMessage().contains("admin.import.teamNotFound")));
    }

    @Test
    void importRejectsNonAdminOperator() {
        when(permissionService.isSystemAdmin(999L)).thenReturn(false);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.importUsers(999L, new MockMultipartFile("file", new byte[]{1})));
        assertEquals("admin.permissionDenied", ex.getMessageKey());
    }
}
