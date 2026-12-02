package com.protask.dto;

import lombok.Data;

import java.util.ArrayList;
import java.util.List;

/**
 * 账号导入结果：errors 非空表示校验失败，未写入任何账号。
 */
@Data
public class AdminUserImportResultVO {

    /** 成功创建的账号数（全部为普通用户） */
    private int created;

    /** 逐行校验错误，非空则整体未导入 */
    private List<AdminUserImportErrorVO> errors = new ArrayList<>();
}
