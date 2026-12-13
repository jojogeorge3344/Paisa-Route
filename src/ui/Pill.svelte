<!-- Status pill (mockup .pill). tone: g green, r red, a amber, v violet, b blue; text is already translated or user data. -->
<script lang="ts">
  let { text, tone = '' }: { text: string; tone?: '' | 'g' | 'r' | 'a' | 'v' | 'b' } = $props();
</script>

<span class="pill {tone ? 'p-' + tone : ''}">{text}</span>
