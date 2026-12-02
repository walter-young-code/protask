package com.protask.service;

import com.protask.common.BusinessException;
import com.protask.common.MessageUtil;
import com.protask.common.ResultCode;
import com.protask.entity.MailSetting;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.Properties;

/**
 * 邮件服务：按管理后台保存的 SMTP 配置动态发信，配置修改即时生效、无需重启。
 * 未启用或未配置时不实际发信，只把密码重置链接打印到日志；
 * 密码重置邮件发送失败只记录日志，不影响接口成功返回（避免暴露账号是否存在）。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MailService {

    private final MailSettingService mailSettingService;
    private final SiteSettingService siteSettingService;

    /** 发送密码重置邮件（未启用时输出日志，不抛异常） */
    public void sendPasswordReset(String to, String link) {
        MailSetting setting = mailSettingService.getCurrent();
        if (!ready(setting)) {
            log.warn("邮件未启用或未配置，密码重置链接 -> 收件人: {}，链接: {}", to, link);
            return;
        }
        String siteName = siteSettingService.getPublicSettings().getName();
        try {
            send(setting, to, MessageUtil.get("mail.resetSubject", siteName),
                    MessageUtil.get("mail.resetBody", siteName, link));
        } catch (Exception e) {
            log.error("密码重置邮件发送失败，收件人: {}", to, e);
        }
    }

    /** 发送测试邮件：配置不可用或发送失败时抛出业务异常，便于后台直接展示原因 */
    public void sendTest(String to) {
        MailSetting setting = mailSettingService.getCurrent();
        if (!ready(setting)) {
            throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailNotConfigured");
        }
        String siteName = siteSettingService.getPublicSettings().getName();
        try {
            send(setting, to, MessageUtil.get("mail.testSubject", siteName),
                    MessageUtil.get("mail.testBody", siteName));
        } catch (Exception e) {
            log.error("测试邮件发送失败，收件人: {}，主机: {}", to, setting.getHost(), e);
            throw new BusinessException(ResultCode.BAD_REQUEST, "admin.mailTestFailed",
                    e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
        }
    }

    /** 是否已完成发信所需的最小配置 */
    private static boolean ready(MailSetting setting) {
        return setting != null
                && Boolean.TRUE.equals(setting.getEnabled())
                && StringUtils.hasText(setting.getHost());
    }

    private void send(MailSetting setting, String to, String subject, String text) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        String sender = StringUtils.hasText(setting.getSender())
                ? setting.getSender() : setting.getUsername();
        if (StringUtils.hasText(sender)) {
            message.setFrom(sender);
        }
        buildSender(setting).send(message);
    }

    /** 按配置构造发信器：465 用 SSL，587 用 STARTTLS */
    private static JavaMailSenderImpl buildSender(MailSetting setting) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(setting.getHost());
        sender.setPort(setting.getPort() != null ? setting.getPort() : 465);
        sender.setDefaultEncoding("UTF-8");
        if (StringUtils.hasText(setting.getUsername())) {
            sender.setUsername(setting.getUsername());
        }
        if (StringUtils.hasText(setting.getPassword())) {
            sender.setPassword(setting.getPassword());
        }
        Properties props = new Properties();
        props.put("mail.smtp.auth", String.valueOf(setting.getAuth() == null || setting.getAuth()));
        props.put("mail.smtp.ssl.enable", String.valueOf(setting.getSslEnabled() == null || setting.getSslEnabled()));
        props.put("mail.smtp.starttls.enable", String.valueOf(Boolean.TRUE.equals(setting.getStarttls())));
        // 避免 SMTP 不可达时请求被长时间挂起（后台测试邮件可快速失败）
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        sender.setJavaMailProperties(props);
        return sender;
    }
}
