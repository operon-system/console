<script lang="ts">
import { defineComponent, h } from 'vue';

import { parseInlineCode } from '../utils/inline-code';

const CODE_CLASS =
  'rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] font-medium text-foreground';

export default defineComponent({
  name: 'InlineCodeText',
  props: {
    text: {
      required: true,
      type: String,
    },
  },
  setup(props) {
    return () => {
      const value = props.text;
      if (!value) return null;
      if (!value.includes('`')) return value;
      return parseInlineCode(value).map((seg, idx) =>
        seg.code
          ? h('code', { class: CODE_CLASS, key: idx }, seg.text)
          : seg.text,
      );
    };
  },
});
</script>
