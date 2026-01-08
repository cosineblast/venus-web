<script lang="ts">
  type Props = {
    count: number
  };

  let { count } = $props();

  const increment = () => {
    count += 1
  }

  const decrement = () => {
    count += 1
  }
</script>

<style>
</style>
