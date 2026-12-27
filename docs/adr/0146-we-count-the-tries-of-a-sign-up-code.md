# We count the tries of a sign-up code

Supabase Auth limits wrong codes by address of the visitor, not by code, so someone with many addresses can guess six digits, and its verify endpoint is public. So the email carries a code of ours that dies at the third wrong try or after ten minutes, with five codes an hour for each address, and a correct one is traded for the token of Supabase Auth, whose own code has ten digits and is never sent. The cost we accept: someone who knows an address without an account can use up its codes and delay its sign-up while they insist.
