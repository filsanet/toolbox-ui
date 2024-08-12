import { component$ } from "@builder.io/qwik";
import { NavLink } from '~/components/NavLink/NavLink';
import styles from "./header.module.css";

export default component$(() => {
  return (
      <header class={styles.container}>

        <nav>
          <img src="/toolbox-circle.svg" alt="Toolbox logo" height="60" width="60" />
          <h1 class="title">Toolbox</h1>
          <ul>
            <li>
              <NavLink href="/" activeClass="text-red-400">Home</NavLink>
            </li>
            <li>
              <NavLink href="/about" activeClass="text-red-400">About</NavLink>
            </li>
          </ul>
        </nav>
      </header>
  );
});