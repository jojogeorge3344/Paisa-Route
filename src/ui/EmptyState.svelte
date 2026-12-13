<!-- Empty list message (mockup .empty). -->
<script lang="ts">
  import { t } from '../i18n/translate.ts';
  let { text }: { text: string } = $props();
</script>

<div class="empty">{t(text)}</div>
