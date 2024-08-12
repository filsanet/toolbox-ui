import type { DocumentHead } from "@builder.io/qwik-city"; 
//import { server$ } from "@builder.io/qwik-city";
import { component$ } from "@builder.io/qwik";
import { toolbox } from '~/lib/tools.json.js';
import Card from '~/components/card/card';
import { NavLink } from "~/components/NavLink/NavLink.js";


interface ToolData {
  id: string,
  name: string,
  description: string,
  icon: string,
  status: string,
  url: string
}

  
export default component$(() => {


  const data = toolbox as ToolData[];

  //const signal = useToolData(); // Readonly<Signal<Product>>
  //return <p>Product name: {signal.value.}</p>;

  return (
    <>
      <div>
        <br />
        <div class="toolcards">
          {data.map(function(tool, i){
            return <Card key={i}>
              <h3 q:slot='title'>{tool.name}</h3>
              <p q:slot="content">{tool.description}</p>
              <NavLink q:slot='footer' href={tool.url} ><button>Try it!</button></NavLink>
            </Card>;
          })
        };
        </div>
        <hr />
        <h2>TO DO</h2>
        <ul>
          <li>Set up Layout: header, footer, nav</li>
          <li>Create simple routes and nav</li>
          <li>....</li>
        </ul>
      </div>
    </>
  );
});


export const head: DocumentHead = {
  title: "Toolbox",
  meta: [
    {
      name: "description",
      content: "Toolbox - a collection of useful tools for business people",
    },
  ],
};
