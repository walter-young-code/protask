package com.protask.config;

import cn.dev33.satoken.stp.StpUtil;
import com.protask.common.BusinessException;
import com.protask.entity.User;
import com.protask.mapper.UserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

/**
 * DisabledUserInterceptor 单元测试：强制改密期间仅放行改密相关接口。
 */
@ExtendWith(MockitoExtension.class)
class DisabledUserInterceptorTest {

    private static final Long USER_ID = 1L;

    @Mock
    private UserMapper userMapper;

    private DisabledUserInterceptor interceptor;

    @BeforeEach
    void setUp() {
        interceptor = new DisabledUserInterceptor(userMapper);
    }

    private MockHttpServletRequest request(String uri) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", uri);
        request.setRequestURI(uri);
        return request;
    }

    private User userNeedingPasswordChange() {
        User user = new User();
        user.setId(USER_ID);
        user.setStatus(1);
        user.setPasswordVersion(0);
        user.setMustChangePassword(true);
        return user;
    }

    @Test
    void blocksBusinessRequestsWhenPasswordChangeRequired() {
        when(userMapper.selectById(USER_ID)).thenReturn(userNeedingPasswordChange());
        try (MockedStatic<StpUtil> stp = Mockito.mockStatic(StpUtil.class)) {
            stp.when(StpUtil::isLogin).thenReturn(true);
            stp.when(StpUtil::getLoginIdAsLong).thenReturn(USER_ID);

            BusinessException ex = assertThrows(BusinessException.class, () -> interceptor.preHandle(
                    request("/api/v1/projects"), new MockHttpServletResponse(), new Object()));
            assertEquals("auth.password.changeRequired", ex.getMessageKey());
        }
    }

    @Test
    void allowsPasswordChangeRelatedRequests() {
        when(userMapper.selectById(USER_ID)).thenReturn(userNeedingPasswordChange());
        try (MockedStatic<StpUtil> stp = Mockito.mockStatic(StpUtil.class)) {
            stp.when(StpUtil::isLogin).thenReturn(true);
            stp.when(StpUtil::getLoginIdAsLong).thenReturn(USER_ID);

            boolean allowed = interceptor.preHandle(
                    request("/api/v1/auth/change-password"), new MockHttpServletResponse(), new Object());
            assertTrue(allowed);
        }
    }
}
