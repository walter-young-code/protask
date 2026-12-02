package com.protask.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 提交密码重置请求：一次性凭证 + 新密码。
 */
@Data
public class PasswordResetConfirmRequest {

    @NotBlank(message = "{validation.resetToken.notBlank}")
    @Size(max = 64, message = "{validation.resetToken.size}")
    private String token;

    @NotBlank(message = "{validation.password.notBlank}")
    @Size(min = 8, max = 50, message = "{validation.password.size}")
    private String newPassword;
}
