package com.protask.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 用户实体。
 */
@Data
@TableName("sys_user")
public class User {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 登录用户名 */
    private String username;

    /** BCrypt 加密密码 */
    private String password;

    /** 昵称 */
    private String nickname;

    /** 名（First Name） */
    private String firstName;

    /** 姓（Last Name） */
    private String lastName;

    /** 邮箱 */
    // 管理后台支持清空邮箱（空串 → null）：默认 NOT_NULL 策略会跳过 null 致静默失败；所有 updateById 均基于全量加载实体，ALWAYS 安全
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private String email;

    /** 头像 URL */
    private String avatar;

    /** 所属团队 ID（可空） */
    // 解除归属需写 NULL（注销用户/团队改「无」）：默认 NOT_NULL 策略会跳过 null 致静默失败；所有 updateById 均基于全量加载实体，ALWAYS 安全
    @TableField(updateStrategy = FieldStrategy.ALWAYS)
    private Long teamId;

    /** 系统角色: admin/user */
    private String role;

    /** 状态: 1 启用, 0 禁用 */
    private Integer status;

    /** 密码版本号: 修改/重置密码时 +1，用于使已签发的旧 token 失效 */
    private Integer passwordVersion;

    /** 强制改密标记: true=下次登录必须修改密码（导入/管理员重置密码后置位） */
    private Boolean mustChangePassword;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    /** 注销时间(软删除标记)，为 null 表示未注销 */
    private LocalDateTime deletedAt;
}
