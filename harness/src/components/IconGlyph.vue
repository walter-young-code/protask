<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ name: string; size?: number | string }>(), {
  size: 18,
})

const PATHS: Record<string, string[]> = {
  chat: ['M4 5h16v11H9l-5 4V5Z'],
  tools: ['M4 8h9M17 8h3M4 16h3M11 16h9'],
  records: ['M7 3h7l5 5v13H7z', 'M14 3v5h5', 'M10 13h6M10 17h4'],
  connect: ['M9.5 14.5l5-5', 'M8 12l-2 2a3.5 3.5 0 0 0 5 5l2-2', 'M16 12l2-2a3.5 3.5 0 0 0-5-5l-2 2'],
  sun: ['M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4'],
  moon: ['M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z'],
  send: ['M21 3 3 10.5l7 3 3 7L21 3Z', 'M10 13.5 21 3'],
  stop: ['M7 7h10v10H7z'],
  plus: ['M12 5v14M5 12h14'],
  download: ['M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14'],
  copy: ['M8 8h12v12H8z', 'M16 4H4v12h4'],
  check: ['M5 12.5 10 17.5 19 7'],
  x: ['M6 6l12 12M18 6 6 18'],
  alert: ['M12 4 2.5 20h19L12 4Z', 'M12 10v4.5'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z', 'M9 12l2 2 4-4'],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z'],
  eyeOff: ['M2.5 12S6 5.5 12 5.5c1.6 0 3 .4 4.2 1M21.5 12s-3.5 6.5-9.5 6.5c-1.6 0-3-.4-4.2-1', 'M4 4l16 16'],
  search: ['M15.5 15.5 20 20'],
  folder: ['M3 7h6l2 2h10v10H3V7Z'],
  gauge: ['M4 18a8 8 0 1 1 16 0', 'M12 18l4-6'],
  link: ['M9.5 14.5l5-5', 'M8 12l-2 2a3.5 3.5 0 0 0 5 5l2-2', 'M16 12l2-2a3.5 3.5 0 0 0-5-5l-2 2'],
  chevronDown: ['M6 9.5 12 15.5 18 9.5'],
  chevronRight: ['M9.5 6 15.5 12 9.5 18'],
  spinner: ['M12 3a9 9 0 1 0 9 9'],
  spark: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z'],
  cpu: ['M8 8h8v8H8z', 'M4 10h4M4 14h4M16 10h4M16 14h4M10 4v4M14 4v4M10 16v4M14 16v4'],
  key: ['M10.5 12.5 20 3M17 6l2.5 2.5M14.5 8.5 17 11'],
  user: ['M5 20c1.5-4 4-5.5 7-5.5s5.5 1.5 7 5.5'],
  logout: ['M10 8l-4 4 4 4M6 12h11', 'M14 4h5v16h-5'],
  refresh: ['M20 12a8 8 0 1 1-2.5-5.8', 'M20 4v4h-4'],
  clock: ['M12 7.5V12l3 2'],
  arrowRight: ['M5 12h13M13 6.5 18.5 12 13 17.5'],
  database: ['M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z', 'M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6', 'M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],
  bolt: ['M13 3 5 14h6l-1 7 8-11h-6l1-7Z'],
  lock: ['M6 11h12v9H6z', 'M9 11V8a3 3 0 0 1 6 0v3'],
  external: ['M14 4h6v6', 'M20 4 11 13', 'M18 14v6H4V6h6'],
  panel: ['M3 5h18v14H3z', 'M15 5v14'],
  trash: ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'],
  info: ['M12 11v5.5'],
  filter: ['M4 6h16l-6 7v6l-4-2v-4L4 6Z'],
  flag: ['M6 4v16M6 5h11l-2 3 2 3H6'],
  layers: ['M12 4l8 4-8 4-8-4 8-4Z', 'M4 12l8 4 8-4', 'M4 16l8 4 8-4'],
  target: [],
  terminal: ['M4 5h16v14H4z', 'M8 10l2.5 2.5L8 15M13 15h4'],
  history: ['M3.5 12a8.5 8.5 0 1 0 3-6.5', 'M3 4v4h4', 'M12 8v4.5l3 1.5'],
  branch: ['M7 4v12M7 8h6a4 4 0 0 1 4 4v4'],
  arrowUp: ['M12 19V5M6 11l6-6 6 6'],
  chevronLeft: ['M14.5 6 8.5 12l6 6'],
  sidebar: ['M3 5h18v14H3z', 'M9 5v14'],
  grid: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  list: ['M4 6h16M4 12h16M4 18h16'],
  sort: ['M4 6h13M4 12h9M4 18h5'],
  settings: ['M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z'],
  help: ['M9.2 9a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.5-2.8 4'],
  keyboard: ['M3 6h18v12H3z', 'M7 10h.01M11 10h.01M15 10h.01M17 10h.01M7 14h10'],
  minimize: ['M5 12h14'],
  maximize: ['M5 5h14v14H5z'],
  restore: ['M8 8h11v11H8z', 'M5 16V5h11'],
  close: ['M6 6l12 12M18 6 6 18'],
  dots: ['M12 6.5h.01M12 12h.01M12 17.5h.01'],
  bell: ['M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6', 'M10.5 20a2 2 0 0 0 3 0'],
  edit: ['M4 20h4l10-10-4-4L4 16v4Z', 'M13.5 6.5l4 4'],
  image: ['M3 5h18v14H3z', 'M3 16l5-5 4 4 3-3 6 6'],
  file: ['M7 3h7l5 5v13H7z', 'M14 3v5h5'],
  archive: ['M3 5h18v4H3z', 'M5 9v10h14V9', 'M10 13h4'],
  sliders: ['M4 8h10M18 8h2M4 16h4M12 16h8'],
  compass: ['M15.5 8.5l-2 5-5 2 2-5 5-2Z'],
  bookmark: ['M6 4h12v16l-6-4-6 4V4Z'],
  globe: ['M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z'],
  play: ['M8 5l11 7-11 7V5Z'],
}

const CIRCLES: Record<string, Array<[number, number, number]>> = {
  tools: [
    [15, 8, 2],
    [9, 16, 2],
  ],
  sun: [[12, 12, 4]],
  eye: [[12, 12, 3]],
  search: [[11, 11, 6]],
  alert: [[12, 17.4, 0.7]],
  info: [
    [12, 12, 8.5],
    [12, 8, 0.7],
  ],
  clock: [[12, 12, 8.5]],
  key: [[8, 15, 3.5]],
  user: [[12, 8, 3.5]],
  target: [
    [12, 12, 8],
    [12, 12, 4],
    [12, 12, 1],
  ],
  branch: [
    [7, 18, 2],
    [17, 18, 2],
    [7, 4, 0],
  ],
  help: [
    [12, 12, 9],
    [12, 17.2, 0.7],
  ],
  compass: [[12, 12, 9]],
  globe: [[12, 12, 9]],
  settings: [[12, 12, 3]],
  dots: [],
}

const paths = computed(() => PATHS[props.name] ?? [])
const circles = computed(() => CIRCLES[props.name] ?? [])
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="(d, i) in paths" :key="`p${i}`" :d="d" />
    <circle v-for="(c, i) in circles" :key="`c${i}`" :cx="c[0]" :cy="c[1]" :r="c[2]" />
  </svg>
</template>