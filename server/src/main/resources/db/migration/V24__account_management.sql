-- =====================================================
-- V24: 账户管理增强
-- 1) 强制修改密码标记：导入/重置密码后首次登录必须改密
-- 2) 密码重置凭证：邮箱找回密码的一次性链接（默认 24 小时有效）
-- 3) 默认密码密文存放于 site_setting（键 default_password_hash），
--    该键不在公开设置接口中读取，不会外泄
-- =====================================================

ALTER TABLE sys_user
    ADD COLUMN must_change_password TINYINT NOT NULL DEFAULT 0 COMMENT '1=登录后必须修改密码';

CREATE TABLE password_reset_token (
    id         BIGINT      NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id    BIGINT      NOT NULL COMMENT '用户ID',
    token      VARCHAR(64) NOT NULL COMMENT '重置凭证(随机串)',
    status     TINYINT     NOT NULL DEFAULT 0 COMMENT '状态: 0 未使用, 1 已使用',
    expires_at DATETIME    NOT NULL COMMENT '过期时间',
    used_at    DATETIME    DEFAULT NULL COMMENT '使用时间',
    created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_token (token),
    KEY idx_user (user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '密码重置凭证表';
