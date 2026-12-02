package com.protask.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * 管理后台邮件配置视图：不回显密码，只告知是否已设置。
 */
@Data
public class MailSettingVO {

    private boolean enabled;

    private String host;

    private Integer port;

    private String username;

    /** 是否已保存 SMTP 密码 */
    private boolean passwordSet;

    private String sender;

    private boolean auth;

    private boolean ssl;

    private boolean starttls;

    private String webBaseUrl;

    private LocalDateTime updatedAt;
}
