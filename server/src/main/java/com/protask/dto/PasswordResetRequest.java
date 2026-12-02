package com.protask.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 忘记密码申请请求：account 为用户名或邮箱。
 */
@Data
public class PasswordResetRequest {

    @NotBlank(message = "{validation.resetAccount.notBlank}")
    @Size(max = 100, message = "{validation.resetAccount.size}")
    private String account;
}
