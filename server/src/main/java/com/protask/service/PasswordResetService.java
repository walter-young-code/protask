package com.protask.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.protask.common.BusinessException;
import com.protask.common.PasswordStrengthValidator;
import com.protask.common.ResultCode;
import com.protask.config.DisabledUserInterceptor;
import com.protask.dto.PasswordResetTokenVO;
import com.protask.entity.PasswordResetToken;
import com.protask.entity.User;
import com.protask.mapper.PasswordResetTokenMapper;
import com.protask.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;

/**
 * 密码找回服务：邮箱申请一次性重置链接（默认 24 小时有效），凭链接提交新密码。
 * 申请接口对账号是否存在统一返回成功，防止账号枚举；链接使用后立即作废，
 * 重置成功会递增密码版本号使该用户所有旧 token 失效。
 */
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    /** 重置链接有效期（小时） */
    private static final int VALID_HOURS = 24;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserMapper userMapper;
    private final PasswordResetTokenMapper passwordResetTokenMapper;
    private final PasswordEncoder passwordEncoder;
    private final MailService mailService;
    private final MailSettingService mailSettingService;
    private final DisabledUserInterceptor disabledUserInterceptor;

    /**
     * 申请重置链接：account 可为用户名或邮箱。
     * 邮箱命中多条（历史脏数据）时不发信，避免把链接发给错误的人，仍统一返回成功。
     */
    public void requestReset(String account) {
        if (!StringUtils.hasText(account)) {
            return;
        }
        String value = account.trim();
        List<User> matched = userMapper.selectList(new LambdaQueryWrapper<User>()
                .and(w -> w.eq(User::getUsername, value).or().eq(User::getEmail, value))
                .isNull(User::getDeletedAt)
                .eq(User::getStatus, 1));
        if (matched.size() != 1) {
            return;
        }
        User user = matched.get(0);
        if (!StringUtils.hasText(user.getEmail())) {
            return;
        }
        // 失效该用户此前未使用的重置链接，保证只有最新一封邮件可用
        PasswordResetToken expire = new PasswordResetToken();
        expire.setStatus(1);
        expire.setUsedAt(LocalDateTime.now());
        passwordResetTokenMapper.update(expire, new LambdaQueryWrapper<PasswordResetToken>()
                .eq(PasswordResetToken::getUserId, user.getId())
                .eq(PasswordResetToken::getStatus, 0));

        byte[] bytes = new byte[24];
        SECURE_RANDOM.nextBytes(bytes);
        PasswordResetToken record = new PasswordResetToken();
        record.setUserId(user.getId());
        record.setToken(HexFormat.of().formatHex(bytes));
        record.setStatus(0);
        record.setExpiresAt(LocalDateTime.now().plusHours(VALID_HOURS));
        passwordResetTokenMapper.insert(record);

        mailService.sendPasswordReset(user.getEmail(), resetLink(record.getToken()));
    }

    /** 校验重置链接状态（重置页加载时调用）：valid / used / expired / invalid */
    public PasswordResetTokenVO validate(String token) {
        PasswordResetToken record = findToken(token);
        if (record == null) {
            return new PasswordResetTokenVO(false, "invalid");
        }
        if (record.getStatus() != null && record.getStatus() == 1) {
            return new PasswordResetTokenVO(false, "used");
        }
        if (record.getExpiresAt() == null || record.getExpiresAt().isBefore(LocalDateTime.now())) {
            return new PasswordResetTokenVO(false, "expired");
        }
        User user = userMapper.selectById(record.getUserId());
        if (user == null || user.getDeletedAt() != null || user.getStatus() == null || user.getStatus() != 1) {
            return new PasswordResetTokenVO(false, "invalid");
        }
        return new PasswordResetTokenVO(true, "valid");
    }

    /**
     * 凭链接重置密码：校验链接 → 强度校验 → 原子消费链接 → 更新密码并失效所有会话。
     */
    @Transactional(rollbackFor = Exception.class)
    public void confirmReset(String token, String newPassword) {
        PasswordResetToken record = findToken(token);
        if (record == null) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "auth.reset.invalid");
        }
        if (record.getStatus() != null && record.getStatus() == 1) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "auth.reset.used");
        }
        if (record.getExpiresAt() == null || record.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "auth.reset.expired");
        }
        User user = userMapper.selectById(record.getUserId());
        if (user == null || user.getDeletedAt() != null || user.getStatus() == null || user.getStatus() != 1) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "auth.reset.invalid");
        }
        PasswordStrengthValidator.validate(newPassword);

        // 原子消费链接：并发提交时只有一个请求能把 status 从 0 改为 1
        PasswordResetToken consume = new PasswordResetToken();
        consume.setStatus(1);
        consume.setUsedAt(LocalDateTime.now());
        int consumed = passwordResetTokenMapper.update(consume, new LambdaQueryWrapper<PasswordResetToken>()
                .eq(PasswordResetToken::getId, record.getId())
                .eq(PasswordResetToken::getStatus, 0));
        if (consumed == 0) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "auth.reset.used");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setPasswordVersion(user.getPasswordVersion() != null
                ? user.getPasswordVersion() + 1 : 1);
        // 自助重置即完成改密，无需再次强制修改
        user.setMustChangePassword(false);
        userMapper.updateById(user);
        disabledUserInterceptor.evict(user.getId());
    }

    private PasswordResetToken findToken(String token) {
        if (!StringUtils.hasText(token)) {
            return null;
        }
        return passwordResetTokenMapper.selectOne(new LambdaQueryWrapper<PasswordResetToken>()
                .eq(PasswordResetToken::getToken, token.trim()));
    }

    /** 重置链接：数据库配置的站点地址优先（其次环境变量），最后回退请求 Origin */
    private String resetLink(String token) {
        String base = mailSettingService.resolveWebBaseUrl();
        if (!StringUtils.hasText(base)) {
            base = requestOrigin();
        }
        if (base == null) {
            base = "";
        }
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/reset-password?token=" + token;
    }

    private String requestOrigin() {
        ServletRequestAttributes attrs =
                (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        return attrs != null ? attrs.getRequest().getHeader("Origin") : null;
    }
}
