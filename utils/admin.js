import { getSession } from './session'

// 管理员白名单：按登录账号名匹配
export const ADMIN_USER_NAMES = ['杨思见']

export function isAdminUserName(userName) {
	return ADMIN_USER_NAMES.indexOf(String(userName || '').trim()) >= 0
}

// 当前登录用户是否为管理员（管理员打卡不受时间窗口与设备限制）
export function isAdminSession(session) {
	const target = session || getSession()
	return isAdminUserName(target && target.userName)
}
