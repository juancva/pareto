DROP POLICY "Admins can delete app assets" ON storage.objects;
DROP POLICY "Admins can update app assets" ON storage.objects;
DROP POLICY "Admins can upload app assets" ON storage.objects;
CREATE POLICY "Admins can delete app assets" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));

CREATE POLICY "Admins can update app assets" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text")))))) WITH CHECK ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));

CREATE POLICY "Admins can upload app assets" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));
