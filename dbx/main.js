import { createApp } from 'vue'
import Main from '../src/components/MainTrainer.vue'
import Floating from '../src/components/FloatingTrainer.vue'
import '../src/style.css'
import './style.css'
import { initialize } from './bridge.js'

async function mount() {
  const floating = await initialize()
  document.documentElement.classList.add(floating ? 'floating-document' : 'utools-document')
  createApp(floating ? Floating : Main).mount('#app')
}

mount().catch(error => {
  document.querySelector('#app').textContent = '无法启动训练助手。' + error.message
})
