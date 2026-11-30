// @ts-nocheck
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import obfuscator from 'vite-plugin-javascript-obfuscator'

const obfuscatorPlugin = typeof obfuscator === 'function' ? obfuscator : obfuscator?.default

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production'

  const plugins = [react()]

  // BẢO MẬT SRS MỤC 4: Mã hóa Javascript (Làm phẳng luồng điều khiển, mã hóa chuỗi Base64, đổi tên biến vô nghĩa)
  if (isProd && obfuscatorPlugin) {
    plugins.push(
      obfuscatorPlugin({
        options: {
          compact: true,
          controlFlowFlattening: true,
          controlFlowFlatteningThreshold: 0.75,
          numbersToExpressions: true,
          simplify: true,
          stringArray: true,
          stringArrayEncoding: ['base64'],
          stringArrayThreshold: 0.8,
          splitStrings: true,
          splitStringsChunkLength: 10,
          rotateStringArray: true,
          deadCodeInjection: false,
          debugProtection: true,
          debugProtectionInterval: 4000,
          disableConsoleOutput: true
        }
      })
    )
  }

  return {
    plugins,
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
          secure: false
        }
      }
    }
  }
})
