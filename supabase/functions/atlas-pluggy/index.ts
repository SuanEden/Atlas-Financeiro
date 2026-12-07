import {createPluggyHandler} from './handler.ts';

Deno.serve(createPluggyHandler({env:name=>Deno.env.get(name)}));
