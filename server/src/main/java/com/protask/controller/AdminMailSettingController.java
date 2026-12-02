package com.protask.controller;

import cn.dev33.satoken.stp.StpUtil;
import com.protask.common.Result;
import com.protask.dto.MailSettingRequest;
import com.protask.dto.MailSettingVO;
import com.protask.dto.MailTestRequest;
import com.protask.service.MailService;
import com.protask.service.MailSettingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 管理后台邮件配置接口（仅系统管理员）：读取、保存 SMTP 配置与发送测试邮件。
 */
@RestController
@RequestMapping("/api/v1/admin/mail-settings")
@RequiredArgsConstructor
public class AdminMailSettingController {

    private final MailSettingService mailSettingService;
    private final MailService mailService;

    /** 读取邮件配置（不含密码，仅返回是否已设置） */
    @GetMapping
    public Result<MailSettingVO> getSettings() {
        return Result.ok(mailSettingService.getSettings(StpUtil.getLoginIdAsLong()));
    }

    /** 保存邮件配置（密码留空表示不修改） */
    @PutMapping
    public Result<MailSettingVO> saveSettings(@Valid @RequestBody MailSettingRequest request) {
        return Result.ok(mailSettingService.save(StpUtil.getLoginIdAsLong(), request));
    }

    /** 使用已保存的配置发送测试邮件 */
    @PostMapping("/test")
    public Result<Void> sendTest(@Valid @RequestBody MailTestRequest request) {
        Long operatorId = StpUtil.getLoginIdAsLong();
        // 复用读取接口完成管理员校验
        mailSettingService.getSettings(operatorId);
        mailService.sendTest(request.getTo());
        return Result.ok();
    }
}
