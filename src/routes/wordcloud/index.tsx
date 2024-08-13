import {  component$, useStyles$ } from "@builder.io/qwik"
import ToolStyles from '../tools.css?inline'
import type { DocumentHead } from "@builder.io/qwik-city";

export default component$(() => {
  useStyles$(ToolStyles)


  return (
    <article>
      <h2>WordCloud</h2>
      <p>We will populate DocumentHead from a json file.</p>
      <p>This page will have a multi-tab wordcloud tool.</p>
    </article>
  )
});

export const head: DocumentHead = {
  title: 'WordCloud',
  meta: [{
    name: "description",
    content: "Create interesting word clouds for presentations"
  }]
}