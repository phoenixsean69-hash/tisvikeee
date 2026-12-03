# M01 - Mobile workspace restructuring
Based on mobile main a743f2c (Batch 1B NetCore foundation). No Appwrite writes or credentials. This batch is a UI/navigation foundation only. A workspace selector is not an authorization mechanism. Driver mode is a preview until M02 and subsequent backend work. The user opens Profile > Explore driver workspace and can switch back at any time. Both modes retain Safe Now and the same mounted root safety engine. The original local data store, Android code, permissions, App icon, and all safety services remain unchanged. Mode resets to general user when the app restarts. Personal check-ins are not server-verified trip history.

## Device acceptance
- General user: Home, Ride, Safe Now, Trips, Profile. Original ride flow, saved destinations, timer, Smart Facts, safety tools and local contacts work.
- Profile > Explore driver workspace: Home, Requests, Safe Now, Trips, Profile. No fake availability, no fabricated requests, no sign-up claim. Switch back via Home or Profile.
- Verify Android back from driver Requests returns driver Home; brand returns current workspace Home. Open Safe Now from both modes. No additional permissions or re-arming during a workspace switch. Test only with non-dispatching motion drills and consenting test contacts; no live emergency event.
- Existing local contacts and check-ins survive app restart. Driver workspace is not persisted. Check layout on narrow Android screen, and use the latest Batch 1B dev APK, not Expo Go.
- M02: inspect actual Appwrite endpoint and schema, implement guest-safe authentication and server-authorized account/driver binding. No private evidence in general-user APIs. Do not treat seed availability or intake acceptance as ride eligibility.
