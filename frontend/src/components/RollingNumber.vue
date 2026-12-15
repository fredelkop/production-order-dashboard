<script setup>
import { computed } from 'vue';

const props = defineProps({
  value: { type: Number, required: true },
  /** Full sentence for assistive tech; the visual layer is aria-hidden. */
  description: { type: String, default: '' },
});

const formatted = computed(() => new Intl.NumberFormat('en-MY').format(props.value ?? 0));
const glyphs = computed(() => [...formatted.value]);
const isDigit = (glyph) => /\d/.test(glyph);
</script>

<template>
  <span class="roll">
    <span class="roll__visual" aria-hidden="true">
      <span
        v-for="(glyph, index) in glyphs"
        :key="`${glyphs.length}-${index}`"
        class="roll__glyph"
        :class="isDigit(glyph) ? 'roll__glyph--digit' : 'roll__glyph--text'"
      >
        <span
          v-if="isDigit(glyph)"
          class="roll__column"
          :style="{ transform: `translateY(${-Number(glyph)}em)` }"
        >
          <span v-for="digit in 10" :key="digit" class="roll__digit">{{ digit - 1 }}</span>
        </span>
        <template v-else>{{ glyph }}</template>
      </span>
    </span>
    <span class="visually-hidden">{{ description || formatted }}</span>
  </span>
</template>
