<script lang="ts">
export const SUPPORT_PAYMENT_LINK = 'https://buy.stripe.com/14A00j1dFcBv2FUdYcgjC02'
</script>

<script setup lang="ts">
const openPaymentLink = () => window.open(SUPPORT_PAYMENT_LINK, '_blank', 'noreferrer')
</script>

<template>
  <button class="secondary" title="Support Phase999 (opens Stripe in your browser)" @click="openPaymentLink">
    <span aria-hidden="true">☕</span> Support
  </button>
</template>
