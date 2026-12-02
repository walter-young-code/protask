package com.protask.controller;

import cn.dev33.satoken.stp.StpUtil;
import com.protask.common.Result;
import com.protask.dto.AdminUserCreateRequest;
import com.protask.dto.AdminUserDeleteRequest;
import com.protask.dto.AdminUserImportResultVO;
import com.protask.dto.AdminUserQuery;
import com.protask.dto.AdminUserUpdateRequest;
import com.protask.dto.AdminUserVO;
import com.protask.dto.DefaultPasswordRequest;
import com.protask.dto.DefaultPasswordVO;
import com.protask.dto.PageResult;
import com.protask.dto.ResetPasswordRequest;
import com.protask.service.AdminUserImportService;
import com.protask.service.AdminUserService;
import com.protask.service.DefaultPasswordService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

/**
 * 管理后台用户接口（仅系统管理员可访问）。
 */
@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final AdminUserImportService adminUserImportService;
    private final DefaultPasswordService defaultPasswordService;

    private static final MediaType XLSX = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    /** 分页查询用户（关键字 + 状态过滤） */
    @GetMapping
    public Result<PageResult<AdminUserVO>> page(AdminUserQuery query) {
        return Result.ok(adminUserService.page(StpUtil.getLoginIdAsLong(), query));
    }

    /** 创建用户 */
    @PostMapping
    public Result<AdminUserVO> create(@Valid @RequestBody AdminUserCreateRequest request) {
        return Result.ok(adminUserService.create(StpUtil.getLoginIdAsLong(), request));
    }

    /** 更新用户（昵称/邮箱/角色/状态，用户名不可修改） */
    @PutMapping("/{id}")
    public Result<AdminUserVO> update(@PathVariable Long id, @Valid @RequestBody AdminUserUpdateRequest request) {
        return Result.ok(adminUserService.update(StpUtil.getLoginIdAsLong(), id, request));
    }

    /** 重置密码 */
    @PutMapping("/{id}/password")
    public Result<Void> resetPassword(@PathVariable Long id, @Valid @RequestBody ResetPasswordRequest request) {
        adminUserService.resetPassword(StpUtil.getLoginIdAsLong(), id, request.getPassword());
        return Result.ok();
    }

    /** 注销用户（不可逆）：可指定项目接管人，历史数据保留 */
    @DeleteMapping("/{id}")
    public Result<Void> deleteUser(@PathVariable Long id,
                                   @RequestBody(required = false) AdminUserDeleteRequest request) {
        adminUserService.deleteUser(StpUtil.getLoginIdAsLong(), id,
                request != null ? request.getTakeoverUserId() : null);
        return Result.ok();
    }

    /** 默认密码是否已配置（供账号导入使用，不回显密码） */
    @GetMapping("/default-password")
    public Result<DefaultPasswordVO> getDefaultPassword() {
        return Result.ok(defaultPasswordService.getState(StpUtil.getLoginIdAsLong()));
    }

    /** 设置默认密码（导入账号时未填初始密码则使用该密码） */
    @PutMapping("/default-password")
    public Result<DefaultPasswordVO> setDefaultPassword(@Valid @RequestBody DefaultPasswordRequest request) {
        return Result.ok(defaultPasswordService.setDefaultPassword(
                StpUtil.getLoginIdAsLong(), request.getPassword()));
    }

    /** 下载账号导入模板（.xlsx） */
    @GetMapping("/import-template")
    public ResponseEntity<byte[]> importTemplate() {
        byte[] xlsx = adminUserImportService.importTemplate(StpUtil.getLoginIdAsLong());
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("account-import-template.xlsx", StandardCharsets.UTF_8)
                        .build().toString())
                .contentType(XLSX)
                .body(xlsx);
    }

    /** 批量导入账号：仅创建普通用户，任一行错误则整体不导入 */
    @PostMapping("/import")
    public Result<AdminUserImportResultVO> importUsers(@RequestParam("file") MultipartFile file) {
        return Result.ok(adminUserImportService.importUsers(StpUtil.getLoginIdAsLong(), file));
    }
}
