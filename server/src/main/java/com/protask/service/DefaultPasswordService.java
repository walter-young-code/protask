package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.common.PasswordStrengthValidator;
import com.protask.common.ResultCode;
import com.protask.dto.DefaultPasswordVO;
import com.protask.entity.SiteSetting;
import com.protask.mapper.SiteSettingMapper;
import com.protask.permission.PermissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * 默认密码服务：管理后台设定，供账号导入时新账号复用。
 * 只保存 BCrypt 密文，任何接口都不回显明文或密文。
 */
@Service
@RequiredArgsConstructor
public class DefaultPasswordService {

    /** 存放于 site_setting 的键；公开设置接口不读取该键 */
    private static final String KEY_DEFAULT_PASSWORD_HASH = "default_password_hash";

    private final SiteSettingMapper siteSettingMapper;
    private final PasswordEncoder passwordEncoder;
    private final PermissionService permissionService;

    /** 查询默认密码是否已配置（仅系统管理员） */
    public DefaultPasswordVO getState(Long operatorId) {
        requireAdmin(operatorId);
        DefaultPasswordVO vo = new DefaultPasswordVO();
        vo.setConfigured(StringUtils.hasText(findHash()));
        return vo;
    }

    /** 设定默认密码：强度校验后保存 BCrypt 密文（仅系统管理员） */
    public DefaultPasswordVO setDefaultPassword(Long operatorId, String password) {
        requireAdmin(operatorId);
        PasswordStrengthValidator.validate(password);
        String encoded = passwordEncoder.encode(password);
        SiteSetting existing = siteSettingMapper.selectById(KEY_DEFAULT_PASSWORD_HASH);
        if (existing == null) {
            SiteSetting record = new SiteSetting();
            record.setSettingKey(KEY_DEFAULT_PASSWORD_HASH);
            record.setSettingValue(encoded);
            siteSettingMapper.insert(record);
        } else {
            existing.setSettingValue(encoded);
            siteSettingMapper.updateById(existing);
        }
        DefaultPasswordVO vo = new DefaultPasswordVO();
        vo.setConfigured(true);
        return vo;
    }

    /** 读取默认密码密文（未配置返回 null）；调用方需自行完成管理员校验 */
    public String findHash() {
        SiteSetting record = siteSettingMapper.selectById(KEY_DEFAULT_PASSWORD_HASH);
        return record != null && StringUtils.hasText(record.getSettingValue())
                ? record.getSettingValue() : null;
    }

    private void requireAdmin(Long operatorId) {
        if (!permissionService.isSystemAdmin(operatorId)) {
            throw new BusinessException(ResultCode.FORBIDDEN, "admin.permissionDenied");
        }
    }
}
