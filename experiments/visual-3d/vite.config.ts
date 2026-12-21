import {bridge} from './dust/bridge'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
export default defineConfig({
 root:import.meta.dirname,
 publicDir:false,
 envPrefix:[],
 cacheDir:resolve('node_modules/.vite-visual-3d'),
 plugins:[react(),bridge()],
 resolve:{alias:{'@':resolve('src')}},
 define:{__PLETHORA_RUNTIME_TARGET__:JSON.stringify('web'),__PLETHORA_BUILD_PROFILE__:JSON.stringify('development'),__PWA_MODE__:false},
 server:{host:'127.0.0.1',port:5273,strictPort:true,fs:{allow:[resolve('src'),resolve('node_modules'),import.meta.dirname],deny:['**/.env*','**/*.pem','**/.git/**','**/results/**']}}
})
