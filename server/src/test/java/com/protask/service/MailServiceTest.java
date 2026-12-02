package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.entity.MailSetting;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

/**
 * MailService 单元测试：未启用/未配置时不实际发信、测试邮件给出明确错误。
 */
@ExtendWith(MockitoExtension.class)
class MailServiceTest {

    @Mock
    private MailSettingService mailSettingService;

    @Mock
    private SiteSettingService siteSettingService;

    private MailService service;

    @BeforeEach
    void setUp() {
        service = new MailService(mailSettingService, siteSettingService);
    }

    private MailSetting setting(boolean enabled, String host) {
        MailSetting setting = new MailSetting();
        setting.setId(1);
        setting.setEnabled(enabled);
        setting.setHost(host);
        setting.setPort(465);
        setting.setAuth(true);
        setting.setSslEnabled(true);
        setting.setStarttls(false);
        return setting;
    }

    @Test
    void sendPasswordResetSkipsWhenNotConfigured() {
        when(mailSettingService.getCurrent()).thenReturn(null);
        assertDoesNotThrow(() ->
                service.sendPasswordReset("a@example.com", "https://task.example.com/reset-password?token=t"));
    }

    @Test
    void sendPasswordResetSkipsWhenDisabled() {
        when(mailSettingService.getCurrent()).thenReturn(setting(false, "smtp.example.com"));
        assertDoesNotThrow(() ->
                service.sendPasswordReset("a@example.com", "https://task.example.com/reset-password?token=t"));
    }

    @Test
    void sendTestRejectsWhenNotConfigured() {
        when(mailSettingService.getCurrent()).thenReturn(null);
        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.sendTest("a@example.com"));
        assertEquals("admin.mailNotConfigured", ex.getMessageKey());
    }

    @Test
    void sendTestRejectsWhenDisabled() {
        when(mailSettingService.getCurrent()).thenReturn(setting(false, "smtp.example.com"));
        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.sendTest("a@example.com"));
        assertEquals("admin.mailNotConfigured", ex.getMessageKey());
    }
}
