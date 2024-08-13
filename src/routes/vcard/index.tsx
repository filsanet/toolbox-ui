import {  component$, useStyles$ } from "@builder.io/qwik"
import ToolStyles from '../tools.css?inline'
import type { DocumentHead } from "@builder.io/qwik-city";

export default component$(() => {
  useStyles$(ToolStyles)


  return (
    <article>
      <h2>vCard</h2>
      <p>We will populate DocumentHead from a json file.</p>
      <p>This page will have the vCard and QRCode tool.</p>
    </article>
  )
});

export const head: DocumentHead = {
  title: 'vCard',
  meta: [{
    name: "description",
    content: "vCard - creat digital business cards"
  }]
}