package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.common.ResultCode;
import com.protask.dto.MailSettingRequest;
import com.protask.dto.MailSettingVO;
import com.protask.entity.MailSetting;
import com.protask.mapper.MailSettingMapper;
import com.protask.permission.PermissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;

/**
 * 邮件配置服务：管理后台维护 SMTP 参数（单行配置），发信时实时读取。
 * 仅系统管理员可读写；密码不回显，保存时留空表示沿用原值。
 */
@Service
@RequiredArgsConstructor
public class MailSettingService {

    /** 单行配置固定主键 */
    private static final int SETTING_ID = 1;

    private static final int DEFAULT_PORT = 465;

    private final MailSettingMapper mailSettingMapper;
    private final PermissionService permissionService;

    /** 邮件内链接的兜底站点地址（数据库未配置时使用） */
    @Value("${protask.web-base-url:}")
    private String fallbackWebBaseUrl;

    /** 读取配置（仅系统管理员）：未初始化时返回默认值 */
    public MailSettingVO getSettings(Long operatorId) {
        requireAdmin(operatorId);
        return toVO(getCurrent());
    }

    /**
     * 保存配置（仅系统管理员）：启用时校验主机/发件人/密码，密码留空沿用原值。
     */
    @Transactional(rollbackFor = Exception.class)
    public MailSettingVO save(Long operatorId, MailSettingRequest request) {
        requireAdmin(operatorId);
        MailSetting current = getCurrent();
        MailSetting target = current != null ? current : defaults();
        target.setEnabled(Boolean.TRUE.equals(request.getEnabled()));
        target.setHost(trimToNull(request.getHost()));
        target.setUsername(trimToNull(request.getUsername()));
        target.setSender(trimToNull(request.getSender()));
        target.setPort(request.getPort() != null ? request.getPort() : DEFAULT_PORT);
        target.setAuth(request.getAuth() == null || request.getAuth());
        target.setSslEnabled(request.getSsl() == null || request.getSsl());
        target.setStarttls(Boolean.TRUE.equals(request.getStarttls()));
        String webBaseUrl = trimToNull(request.getWebBaseUrl());
        if (webBaseUrl != null && !webBaseUrl.startsWith("http://") && !webBaseUrl.startsWith("https://")) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailWebBaseUrlInvalid");
        }
        target.setWebBaseUrl(webBaseUrl);
        // 密码留空表示不修改，避免管理员每次保存都要重输
        if (StringUtils.hasText(request.getPassword())) {
            target.setPassword(request.getPassword().trim());
        }

        if (Boolean.TRUE.equals(target.getEnabled())) {
            if (!StringUtils.hasText(target.getHost())) {
                throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailHostRequired");
            }
            if (!StringUtils.hasText(target.getPassword())) {
                throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailPasswordRequired");
            }
            if (!StringUtils.hasText(target.getSender())) {
                // 未填发件人时回退账号（多数服务商要求发件人与账号一致）
                target.setSender(target.getUsername());
            }
            if (!StringUtils.hasText(target.getSender())) {
                throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailSenderRequired");
            }
        }

        target.setUpdatedBy(operatorId);
        target.setUpdatedAt(LocalDateTime.now());
        if (current == null) {
            mailSettingMapper.insert(target);
        } else {
            mailSettingMapper.updateById(target);
        }
        return toVO(target);
    }

    /** 读取当前配置（内部使用，不做管理员校验；未初始化返回 null） */
    public MailSetting getCurrent() {
        return mailSettingMapper.selectById(SETTING_ID);
    }

    /** 邮件内链接站点地址：数据库优先，其次环境变量（请求 Origin 由调用方兜底） */
    public String resolveWebBaseUrl() {
        MailSetting current = getCurrent();
        if (current != null && StringUtils.hasText(current.getWebBaseUrl())) {
            return current.getWebBaseUrl().trim();
        }
        return StringUtils.hasText(fallbackWebBaseUrl) ? fallbackWebBaseUrl.trim() : null;
    }

    private MailSetting defaults() {
        MailSetting setting = new MailSetting();
        setting.setId(SETTING_ID);
        setting.setEnabled(false);
        setting.setPort(DEFAULT_PORT);
        setting.setAuth(true);
        setting.setSslEnabled(true);
        setting.setStarttls(false);
        return setting;
    }

    private static MailSettingVO toVO(MailSetting setting) {
        MailSettingVO vo = new MailSettingVO();
        if (setting == null) {
            vo.setEnabled(false);
            vo.setPort(DEFAULT_PORT);
            vo.setAuth(true);
            vo.setSsl(true);
            vo.setStarttls(false);
            vo.setPasswordSet(false);
            return vo;
        }
        vo.setEnabled(Boolean.TRUE.equals(setting.getEnabled()));
        vo.setHost(setting.getHost());
        vo.setPort(setting.getPort() != null ? setting.getPort() : DEFAULT_PORT);
        vo.setUsername(setting.getUsername());
        vo.setPasswordSet(StringUtils.hasText(setting.getPassword()));
        vo.setSender(setting.getSender());
        vo.setAuth(setting.getAuth() == null || setting.getAuth());
        vo.setSsl(setting.getSslEnabled() == null || setting.getSslEnabled());
        vo.setStarttls(Boolean.TRUE.equals(setting.getStarttls()));
        vo.setWebBaseUrl(setting.getWebBaseUrl());
        vo.setUpdatedAt(setting.getUpdatedAt());
        return vo;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private void requireAdmin(Long operatorId) {
        if (!permissionService.isSystemAdmin(operatorId)) {
            throw new BusinessException(ResultCode.FORBIDDEN, "admin.permissionDenied");
        }
    }
}
