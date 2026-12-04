import { BASE_URL } from '@/utils/config'
import { getToken } from '@/utils/session'
import { getDeviceId } from '@/utils/device'
import { isAdminSession } from '@/utils/admin'
import { logCheckinDiagnostic } from '@/utils/checkin-diagnostics'

// 管理员不受设备限制：每次打卡使用独立设备标识，
// 避免被后端「同一设备 1 小时内只允许同一用户打卡」拦截
function resolveCheckinDeviceId() {
	if (isAdminSession()) {
		return 'admin-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)
	}
	return getDeviceId()
}

export function getMyCheckins({ page = 1, pageSize = 20 } = {}) {
	const token = getToken()
	const url = BASE_URL + '/api/checkins/me?page=' + page + '&pageSize=' + pageSize

	return new Promise((resolve, reject) => {
		if (!token) {
			const error = new Error('登录状态已失效，请重新登录')
			error.isAuthError = true
			reject(error)
			return
		}

		uni.request({
			url,
			method: 'GET',
			header: {
				Authorization: 'Bearer ' + token
			},
			success: (response) => {
				const body = response.data && typeof response.data === 'object' ? response.data : {}
				const message = body.msg || body.message || '获取签到记录失败'
				const isAuthError = response.statusCode === 401 || response.statusCode === 403

				if (response.statusCode < 200 || response.statusCode >= 300 || body.code !== 0 || !body.data || !Array.isArray(body.data.items)) {
					const error = new Error(message)
					error.statusCode = response.statusCode
					error.code = body.code
					error.isAuthError = isAuthError
					console.error('[签到记录接口失败]', {
						url,
						statusCode: response.statusCode,
						response: body
					})
					reject(error)
					return
				}

				const latest = body.data.items[0]
				logCheckinDiagnostic('[远端打卡流水]', {
					page,
					total: Number(body.data.total) || 0,
					latest: latest ? { id: latest.id, pointId: latest.pointId, createdAt: latest.createdAt } : null
				})
				resolve({
					items: body.data.items,
					page: Number(body.data.page) || page,
					pageSize: Number(body.data.pageSize) || pageSize,
					total: Number(body.data.total) || 0
				})
			},
			fail: (error) => {
				const requestError = new Error(error && error.errMsg ? error.errMsg : '网络请求失败')
				requestError.isNetworkError = true
				requestError.originalError = error
				console.error('[签到记录网络失败]', { url, error })
				reject(requestError)
			}
		})
	})
}

export function submitCheckin({ pointId, uid }) {
	const token = getToken()
	return new Promise((resolve, reject) => {
		if (!token) {
			const error = new Error('登录状态已失效，请重新登录')
			error.isAuthError = true
			reject(error)
			return
		}

		uni.request({
			url: BASE_URL + '/api/checkin',
			method: 'POST',
			header: {
				Authorization: 'Bearer ' + token,
				'Content-Type': 'application/json'
			},
			data: {
				pointId,
				uid,
				deviceId: resolveCheckinDeviceId()
			},
			success: (response) => {
				const body = response.data && typeof response.data === 'object' ? response.data : {}
				const success = response.statusCode === 200 && body.code === 0
				logCheckinDiagnostic('[NFC 打卡上传结果]', {
					uid,
					pointId,
					statusCode: response.statusCode,
					code: body.code,
					success,
					dingtalkSync: body.data && body.data.dingtalkSync
				})
				resolve({
					success,
					message: success ? (body.msg || '打卡成功') : (body.msg || '打卡失败'),
					statusCode: response.statusCode,
					body
				})
			},
			fail: (error) => {
				const requestError = new Error(error && error.errMsg ? error.errMsg : '网络请求失败')
				requestError.isNetworkError = true
				requestError.originalError = error
				reject(requestError)
			}
		})
	})
}
