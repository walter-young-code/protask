package com.protask.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

/**
 * 密码重置凭证状态（重置页加载时校验链接）。
 * status 取值：valid / used / expired / invalid，前端按状态展示文案。
 */
@Data
@AllArgsConstructor
public class PasswordResetTokenVO {

    private boolean valid;

    private String status;
}
