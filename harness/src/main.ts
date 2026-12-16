import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

try {
  document.documentElement.dataset.theme =
    localStorage.getItem('harness-theme') === 'light' ? 'light' : 'dark'
} catch {
  document.documentElement.dataset.theme = 'dark'
}

createApp(App).mount('#app')