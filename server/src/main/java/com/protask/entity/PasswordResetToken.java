package com.protask.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 密码重置凭证：邮箱找回密码的一次性链接，默认 24 小时有效。
 */
@Data
@TableName("password_reset_token")
public class PasswordResetToken {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 用户 ID */
    private Long userId;

    /** 重置凭证（随机串，重置链接携带） */
    private String token;

    /** 状态: 0 未使用, 1 已使用 */
    private Integer status;

    /** 过期时间 */
    private LocalDateTime expiresAt;

    /** 使用时间（为 null 表示未使用） */
    private LocalDateTime usedAt;

    private LocalDateTime createdAt;
}
