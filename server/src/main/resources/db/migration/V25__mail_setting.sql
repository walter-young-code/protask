-- =====================================================
-- V25: 管理后台邮件配置（单行配置，id 固定为 1）
-- 说明：SMTP 密码按产品决策明文存储；接口不回显密码，仅返回是否已设置。
-- 未启用时不实际发信，密码重置链接只打印到后端日志。
-- =====================================================

CREATE TABLE mail_setting (
    id           TINYINT      NOT NULL COMMENT '主键：固定为 1',
    enabled      TINYINT      NOT NULL DEFAULT 0 COMMENT '是否实际发信: 1 是, 0 否',
    host         VARCHAR(255) DEFAULT NULL COMMENT 'SMTP 主机',
    port         INT          NOT NULL DEFAULT 465 COMMENT 'SMTP 端口',
    username     VARCHAR(255) DEFAULT NULL COMMENT 'SMTP 账号',
    password     VARCHAR(255) DEFAULT NULL COMMENT 'SMTP 密码/授权码（明文）',
    sender       VARCHAR(255) DEFAULT NULL COMMENT '发件人地址，空则回退账号',
    auth         TINYINT      NOT NULL DEFAULT 1 COMMENT 'SMTP AUTH 开关',
    ssl_enabled  TINYINT      NOT NULL DEFAULT 1 COMMENT 'SMTP SSL 开关（465 端口）',
    starttls     TINYINT      NOT NULL DEFAULT 0 COMMENT 'SMTP STARTTLS 开关（587 端口）',
    web_base_url VARCHAR(255) DEFAULT NULL COMMENT '邮件内链接的站点地址',
    updated_by   BIGINT       DEFAULT NULL COMMENT '最近修改人',
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '邮件发送配置';

INSERT INTO mail_setting (id, enabled, port, auth, ssl_enabled, starttls)
VALUES (1, 0, 465, 1, 1, 0);
