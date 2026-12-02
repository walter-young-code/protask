package com.protask.dto;

import lombok.Data;

/**
 * 默认密码状态：仅暴露是否已设置，永不回显明文或密文。
 */
@Data
public class DefaultPasswordVO {

    /** 是否已配置默认密码 */
    private boolean configured;
}
