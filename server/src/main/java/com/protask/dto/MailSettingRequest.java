package com.protask.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 管理后台邮件配置请求：password 留空表示不修改已保存的密码。
 */
@Data
public class MailSettingRequest {

    /** 是否实际发信 */
    private Boolean enabled;

    @Size(max = 255, message = "{validation.mailField.size}")
    private String host;

    @Min(value = 1, message = "{validation.mailPort.range}")
    @Max(value = 65535, message = "{validation.mailPort.range}")
    private Integer port;

    @Size(max = 255, message = "{validation.mailField.size}")
    private String username;

    /** 留空表示沿用已保存的密码 */
    @Size(max = 255, message = "{validation.mailField.size}")
    private String password;

    @Email(message = "{validation.email.invalid}")
    @Size(max = 255, message = "{validation.mailField.size}")
    private String sender;

    private Boolean auth;

    private Boolean ssl;

    private Boolean starttls;

    /** 邮件内链接的站点地址，如 https://task.example.com */
    @Size(max = 255, message = "{validation.mailField.size}")
    private String webBaseUrl;
}
