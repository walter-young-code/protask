package com.protask.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 管理后台设置默认密码请求（供账号导入使用）。
 */
@Data
public class DefaultPasswordRequest {

    @NotBlank(message = "{validation.password.notBlank}")
    @Size(min = 8, max = 50, message = "{validation.password.size}")
    private String password;
}
