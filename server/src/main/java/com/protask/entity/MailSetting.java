package com.protask.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 邮件发送配置（单行配置，id 固定为 1）。
 * SMTP 密码按产品决策明文存储，接口不返回密码，仅返回是否已设置。
 */
@Data
@TableName("mail_setting")
public class MailSetting {

    /** 固定为 1 */
    @TableId(type = IdType.INPUT)
    private Integer id;

    /** 是否实际发信（false 时只打印重置链接到日志） */
    private Boolean enabled;

    /** SMTP 主机 */
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String host;

    /** SMTP 端口 */
    private Integer port;

    /** SMTP 账号 */
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String username;

    /** SMTP 密码/授权码（明文） */
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String password;

    /** 发件人地址，空则回退账号 */
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String sender;

    /** SMTP AUTH */
    private Boolean auth;

    /** SMTP SSL（465 端口）；列名 ssl_enabled 避开 MySQL 关键字 ssl */
    private Boolean sslEnabled;

    /** SMTP STARTTLS（587 端口） */
    private Boolean starttls;

    /** 邮件内链接的站点地址 */
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String webBaseUrl;

    /** 最近修改人 */
    private Long updatedBy;

    private LocalDateTime updatedAt;
}
