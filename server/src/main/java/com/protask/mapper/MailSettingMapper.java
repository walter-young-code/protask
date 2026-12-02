package com.protask.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.protask.entity.MailSetting;
import org.apache.ibatis.annotations.Mapper;

/**
 * 邮件配置 Mapper。
 */
@Mapper
public interface MailSettingMapper extends BaseMapper<MailSetting> {
}
