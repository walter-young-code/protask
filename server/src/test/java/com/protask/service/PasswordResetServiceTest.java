package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.config.DisabledUserInterceptor;
import com.protask.dto.PasswordResetTokenVO;
import com.protask.entity.PasswordResetToken;
import com.protask.entity.User;
import com.protask.mapper.PasswordResetTokenMapper;
import com.protask.mapper.UserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * PasswordResetService 单元测试：一次性重置链接的申请、状态校验与提交重置。
 */
@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    private static final Long USER_ID = 7L;
    private static final String TOKEN = "0123456789abcdef0123456789abcdef0123456789abcdef";

    @Mock
    private UserMapper userMapper;

    @Mock
    private PasswordResetTokenMapper passwordResetTokenMapper;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private MailService mailService;

    @Mock
    private MailSettingService mailSettingService;

    @Mock
    private DisabledUserInterceptor disabledUserInterceptor;

    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        service = new PasswordResetService(userMapper, passwordResetTokenMapper, passwordEncoder,
                mailService, mailSettingService, disabledUserInterceptor);
    }

    private User activeUser() {
        User user = new User();
        user.setId(USER_ID);
        user.setUsername("alice");
        user.setEmail("alice@example.com");
        user.setStatus(1);
        user.setPasswordVersion(2);
        user.setMustChangePassword(true);
        return user;
    }

    private PasswordResetToken tokenRecord(int status, LocalDateTime expiresAt) {
        PasswordResetToken token = new PasswordResetToken();
        token.setId(99L);
        token.setUserId(USER_ID);
        token.setToken(TOKEN);
        token.setStatus(status);
        token.setExpiresAt(expiresAt);
        return token;
    }

    @Test
    void requestResetCreatesTokenAndSendsMail() {
        when(userMapper.selectList(any())).thenReturn(List.of(activeUser()));
        when(mailSettingService.resolveWebBaseUrl()).thenReturn("https://task.example.com/");

        service.requestReset("alice@example.com");

        ArgumentCaptor<PasswordResetToken> captor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(passwordResetTokenMapper).insert(captor.capture());
        PasswordResetToken created = captor.getValue();
        assertEquals(USER_ID, created.getUserId());
        assertEquals(0, created.getStatus());
        assertNotNull(created.getToken());
        assertEquals(48, created.getToken().length());
        // 链接有效期 24 小时
        assertTrue(created.getExpiresAt().isAfter(LocalDateTime.now().plusHours(23)));
        assertTrue(created.getExpiresAt().isBefore(LocalDateTime.now().plusHours(25)));
        verify(mailService).sendPasswordReset(eq("alice@example.com"),
                eq("https://task.example.com/reset-password?token=" + created.getToken()));
    }

    @Test
    void requestResetSilentlySkipsUnknownAccount() {
        when(userMapper.selectList(any())).thenReturn(List.of());

        service.requestReset("nobody@example.com");

        verify(passwordResetTokenMapper, org.mockito.Mockito.never()).insert(any(PasswordResetToken.class));
        verify(mailService, org.mockito.Mockito.never()).sendPasswordReset(anyString(), anyString());
    }

    @Test
    void validateReportsUsedAndExpired() {
        when(passwordResetTokenMapper.selectOne(any())).thenReturn(tokenRecord(1, LocalDateTime.now().plusHours(1)));
        PasswordResetTokenVO used = service.validate(TOKEN);
        assertFalse(used.isValid());
        assertEquals("used", used.getStatus());

        when(passwordResetTokenMapper.selectOne(any()))
                .thenReturn(tokenRecord(0, LocalDateTime.now().minusHours(1)));
        PasswordResetTokenVO expired = service.validate(TOKEN);
        assertFalse(expired.isValid());
        assertEquals("expired", expired.getStatus());
    }

    @Test
    void confirmResetRejectsUsedToken() {
        when(passwordResetTokenMapper.selectOne(any()))
                .thenReturn(tokenRecord(1, LocalDateTime.now().plusHours(1)));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.confirmReset(TOKEN, "new-pass-1"));
        assertEquals("auth.reset.used", ex.getMessageKey());
    }

    @Test
    void confirmResetUpdatesPasswordAndClearsForceChange() {
        when(passwordResetTokenMapper.selectOne(any()))
                .thenReturn(tokenRecord(0, LocalDateTime.now().plusHours(1)));
        when(userMapper.selectById(USER_ID)).thenReturn(activeUser());
        when(passwordEncoder.encode("new-pass-1")).thenReturn("encoded");
        when(passwordResetTokenMapper.update(any(), any())).thenReturn(1);

        service.confirmReset(TOKEN, "new-pass-1");

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userMapper).updateById(captor.capture());
        User updated = captor.getValue();
        assertEquals("encoded", updated.getPassword());
        // 密码版本号递增使该用户所有旧 token 失效
        assertEquals(3, updated.getPasswordVersion());
        assertFalse(updated.getMustChangePassword());
        verify(disabledUserInterceptor).evict(USER_ID);
    }

    @Test
    void confirmResetRejectsWhenTokenConsumedConcurrently() {
        when(passwordResetTokenMapper.selectOne(any()))
                .thenReturn(tokenRecord(0, LocalDateTime.now().plusHours(1)));
        when(userMapper.selectById(USER_ID)).thenReturn(activeUser());
        when(passwordResetTokenMapper.update(any(), any())).thenReturn(0);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.confirmReset(TOKEN, "new-pass-1"));
        assertEquals("auth.reset.used", ex.getMessageKey());
        verify(userMapper, org.mockito.Mockito.never()).updateById(any(User.class));
    }
}
