<script setup>
defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 18 },
});

// One icon set: 24px grid, 1.75px stroke, round caps, optically centred.
const PATHS = {
  search: ['M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z', 'M16.5 16.5 21 21'],
  bell: ['M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10.3 21a2 2 0 0 0 3.4 0'],
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    'M12 2v2',
    'M12 20v2',
    'M2 12h2',
    'M20 12h2',
    'M4.9 4.9l1.4 1.4',
    'M17.7 17.7l1.4 1.4',
    'M19.1 4.9l-1.4 1.4',
    'M6.3 17.7l-1.4 1.4',
  ],
  moon: ['M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  sort: ['M8 9l4-4 4 4', 'M16 15l-4 4-4-4'],
  refresh: ['M20 12a8 8 0 1 1-2.3-5.6', 'M20 4v5h-5'],
  copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
  'chevron-left': ['M15 6l-6 6 6 6'],
  'chevron-right': ['M9 6l6 6-6 6'],
  alert: ['M12 4 2.5 20h19L12 4Z', 'M12 10v4', 'M12 17.5v.5'],
  trash: ['M4 7h16', 'M9 7V5h6v2', 'M6 7l1 13h10l1-13'],
  check: ['M4 12.5 9 17.5 20 6.5'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M12 11v5', 'M12 8v.5'],
  eye: [
    'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z',
    'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  ],
  'eye-off': [
    'M3 3l18 18',
    'M10.6 6.2A10.6 10.6 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.1 3.6',
    'M6.2 7.6A17 17 0 0 0 2 12s3.5 6 10 6a10.4 10.4 0 0 0 3.4-.6',
    'M9.9 9.9a2.5 2.5 0 0 0 3.5 3.5',
  ],
  logout: ['M9 4H5v16h4', 'M16 8l4 4-4 4', 'M20 12H10'],
};
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="(d, index) in PATHS[name]" :key="index" :d="d" />
  </svg>
</template>
