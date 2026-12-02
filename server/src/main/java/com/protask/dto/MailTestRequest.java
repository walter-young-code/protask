package com.protask.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/**
 * 发送测试邮件请求。
 */
@Data
public class MailTestRequest {

    @NotBlank(message = "{validation.mailTestTo.notBlank}")
    @Email(message = "{validation.email.invalid}")
    private String to;
}
