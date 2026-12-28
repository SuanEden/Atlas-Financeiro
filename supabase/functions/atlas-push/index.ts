import {createPushHandler} from './handler.ts';

Deno.serve(createPushHandler({env:name=>Deno.env.get(name)}));
