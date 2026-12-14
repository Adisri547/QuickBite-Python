import axios from 'axios'

export const http = axios.create({ baseURL: '/api', withCredentials: true, timeout: 16000 })
export const get = (path, config) => http.get(path, config).then(({ data }) => data.data)
export const post = (path, value) => http.post(path, value).then(({ data }) => data.data)
export const put = (path, value) => http.put(path, value).then(({ data }) => data.data)
export const patch = (path, value) => http.patch(path, value).then(({ data }) => data.data)
export const remove = (path) => http.delete(path).then(({ data }) => data.data)
export const message = (error) => error.response?.data?.message || error.message || 'Something went wrong. Please try again.'
export const asset = (path) => path
