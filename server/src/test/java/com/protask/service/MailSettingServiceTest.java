package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.dto.MailSettingRequest;
import com.protask.dto.MailSettingVO;
import com.protask.entity.MailSetting;
import com.protask.mapper.MailSettingMapper;
import com.protask.permission.PermissionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * MailSettingService 单元测试：管理员校验、启用前必填项与密码留空沿用。
 */
@ExtendWith(MockitoExtension.class)
class MailSettingServiceTest {

    private static final Long ADMIN_ID = 1L;
    private static final Long OTHER_ID = 2L;

    @Mock
    private MailSettingMapper mailSettingMapper;

    @Mock
    private PermissionService permissionService;

    private MailSettingService service;

    @BeforeEach
    void setUp() {
        service = new MailSettingService(mailSettingMapper, permissionService);
        ReflectionTestUtils.setField(service, "fallbackWebBaseUrl", "");
        lenient().when(permissionService.isSystemAdmin(ADMIN_ID)).thenReturn(true);
    }

    private MailSetting existing(String password) {
        MailSetting setting = new MailSetting();
        setting.setId(1);
        setting.setEnabled(false);
        setting.setPort(465);
        setting.setAuth(true);
        setting.setSslEnabled(true);
        setting.setStarttls(false);
        setting.setPassword(password);
        return setting;
    }

    private MailSettingRequest request(boolean enabled, String host, String username, String password, String sender) {
        MailSettingRequest request = new MailSettingRequest();
        request.setEnabled(enabled);
        request.setHost(host);
        request.setPort(465);
        request.setUsername(username);
        request.setPassword(password);
        request.setSender(sender);
        request.setAuth(true);
        request.setSsl(true);
        request.setStarttls(false);
        return request;
    }

    @Test
    void getSettingsRejectsNonAdmin() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getSettings(OTHER_ID));
        assertEquals("admin.permissionDenied", ex.getMessageKey());
    }

    @Test
    void saveKeepsPasswordWhenRequestBlank() {
        when(mailSettingMapper.selectById(1)).thenReturn(existing("old-pass"));

        MailSettingVO vo = service.save(ADMIN_ID, request(false, "smtp.example.com", "user", "", null));

        ArgumentCaptor<MailSetting> captor = ArgumentCaptor.forClass(MailSetting.class);
        verify(mailSettingMapper).updateById(captor.capture());
        assertEquals("old-pass", captor.getValue().getPassword());
        assertTrue(vo.isPasswordSet());
    }

    @Test
    void saveRejectsEnabledWithoutHost() {
        when(mailSettingMapper.selectById(1)).thenReturn(existing("pw"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.save(ADMIN_ID, request(true, " ", "user", null, "a@example.com")));
        assertEquals("admin.mailHostRequired", ex.getMessageKey());
        verify(mailSettingMapper, never()).updateById(any(MailSetting.class));
    }

    @Test
    void saveRejectsEnabledWithoutPassword() {
        when(mailSettingMapper.selectById(1)).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.save(ADMIN_ID, request(true, "smtp.example.com", "user", null, "a@example.com")));
        assertEquals("admin.mailPasswordRequired", ex.getMessageKey());
        verify(mailSettingMapper, never()).insert(any(MailSetting.class));
    }

    @Test
    void saveRejectsEnabledWithoutSenderAndUsername() {
        when(mailSettingMapper.selectById(1)).thenReturn(existing("pw"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.save(ADMIN_ID, request(true, "smtp.example.com", null, null, null)));
        assertEquals("admin.mailSenderRequired", ex.getMessageKey());
    }

    @Test
    void saveRejectsInvalidWebBaseUrl() {
        when(mailSettingMapper.selectById(1)).thenReturn(existing("pw"));
        MailSettingRequest request = request(false, null, null, null, null);
        request.setWebBaseUrl("task.example.com");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.save(ADMIN_ID, request));
        assertEquals("admin.mailWebBaseUrlInvalid", ex.getMessageKey());
    }

    @Test
    void resolveWebBaseUrlPrefersDatabaseThenEnv() {
        MailSetting setting = existing("pw");
        setting.setWebBaseUrl("https://db.example.com");
        when(mailSettingMapper.selectById(1)).thenReturn(setting);
        assertEquals("https://db.example.com", service.resolveWebBaseUrl());

        when(mailSettingMapper.selectById(1)).thenReturn(null);
        ReflectionTestUtils.setField(service, "fallbackWebBaseUrl", "https://env.example.com");
        assertEquals("https://env.example.com", service.resolveWebBaseUrl());
    }
}
