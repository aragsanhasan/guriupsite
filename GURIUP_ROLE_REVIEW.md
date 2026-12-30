# GuriUp role and plan review

Local source only. These are dependencies and review priorities. No production permissions or database policies were tested. Only signup was changed in this pass.

## Server decisions

Paths below start at src/app/api and end in route.ts. The line index below includes additional branches, the UI, Firebase Functions and payment SQL.

| Where | Trust decision | Recommendation |
|---|---|---|
| admin:19–30, 155–266 | Stored sadmin role permits management. Admin plan changes also copy paid status into verification fields. | Use a dedicated privileged claim for superadmins. Audit manual entitlements and keep verification independent. |
| admin/notify:32–52, tours/notify:32–52 | Stored roles control notification rights. | Check server claims for elevated actions and keep scopes separate. |
| users:64–89, analytics:36–48 and 177, tour_requests:85–87 | Stored admin roles grant wider access than an individual account. Users update uses an explicit field list. | Use trusted administrator claims alongside scoped ownership checks. |
| agents:42, tenants:43, properties:248–249 and 339 onward | Stored roles control business actions. | Require separate approved professional status for privileged capabilities, and verify resource ownership. |
| hotels:298–412, bookings:57–116 and 282–422, rooms and physical-rooms:94–226, menu:26–30 and 123–252, restaurants:28–32 and 125–253 | Stored admin and hotel roles participate in resource checks. | Bind actions to owned hotel records. Self-selected hoadmin is onboarding, not proof of ownership. |
| reviews:108–116 | Stored roles and isAgent determine review moderation. | Enforce resource-specific authorization and a fixed set of review types. |
| setup:26,62–81 | Form role chooses which profile is updated. | Resolve professional profile from authenticated identity and trusted membership. |
| hotels:100–101, maps:89 and 130, agents:118 and 208 | Stored plan or flags affect visibility or verification. | Use one server entitlement calculation with expiry. Verify identity separately. |
| properties:253–285 and 330–374, hotels:302–320 and 357 onward, agents:165–175 | Broad request objects reach write operations. These are review candidates, not proof that protected fields persist. | Allowlist editable fields. Compute entitlements and quotas in a trusted transaction. Check the other payload transfers indexed below. |
| cron/daily-maintenance and Firebase Functions index.js | Scheduled expiry and synchronization consume stored plans. | Check current entitlements at access time as well as during cleanup. |
| Firebase Functions waafi.sql:18–23,69–80 | Payment processing reads stored tier and expiry, uses server pricing and writes paid tiers. | Keep RPC permissions restricted and reconcile paid records. |
| admin/manage/guard.ts | Checks current Firebase custom claims. | Separate from the older stored-role paths above. The new grant script only sets admin=true. |

## Scope and limitations

No other route was rewritten. Flutter and web controls can influence navigation, presentation, pricing displays, or request payloads. A UI reference alone is not evidence of a server permission. The index deliberately includes field definitions, filters, selectors and broad payload transfers to help manual follow-up. Indirect aliases, dynamically constructed keys, policies, database triggers, deployed variants and external applications may not appear. No secret values or database records are included.

## Source line index

## Website server

Base folder: src/app/api

File | Role | Plan | Verification | Payload review
---|---|---|---|---
| admin/manage/guard.ts | 25 |  |  |  |
| admin/notify/route.ts | 25, 29, 32, 49, 50, 52 |  |  |  |
| admin/route.ts | 26, 30, 237 | 43, 83, 84, 109, 165, 166, 167, 169, 170, 171, 173, 185, 209, 210, 211, 213, 225, 229, 230, 238, 242, 243, 250, 265, 266 | 111, 170, 171, 229, 242, 266 | 203 |
| agents/route.ts | 36, 42, 160 | 112, 118, 208, 209, 242 | 209, 247 | 165, 175, 189 |
| analytics/route.ts | 35, 36, 48, 177 |  |  |  |
| bookings/route.ts | 31, 37, 41, 57, 58, 92, 112, 116, 282, 299, 304, 306, 400, 401, 402, 422 |  |  | 284, 374 |
| cron/daily-maintenance/route.ts | 8 | 46, 47, 48, 55, 56, 57, 64, 65, 66 |  |  |
| events/route.ts | 47 |  |  |  |
| hotels/route.ts | 25, 31, 35, 43, 298, 299, 300, 328, 351, 352, 353, 362, 402, 403, 404, 412 | 41, 42, 43, 100, 101, 153, 154, 208, 226 | 101, 154, 156 | 357, 378 |
| maps/route.ts | 129 | 87, 88, 89, 110, 128, 129, 130, 149 | 89, 91, 109, 130, 132, 148 |  |
| menu/route.ts | 19, 23, 26, 29, 30, 123, 124, 131, 190, 191, 199, 242, 243, 252 |  |  | 96, 127, 143, 172, 194, 207, 214, 224 |
| orders/route.ts |  | 35, 36, 46, 51, 54, 55, 59, 61, 62, 69, 70 |  |  |
| physical-rooms/route.ts | 25, 30, 34, 94, 95, 96, 105, 156, 157, 158, 173, 212, 213, 214, 226 |  |  | 100, 123, 166, 187 |
| properties/route.ts | 25, 30, 34, 39, 248, 249, 339, 340, 352, 414, 415, 427 | 37, 38, 39, 185, 262, 291, 329, 380, 448, 449, 508, 538 | 449, 450, 451, 537 | 263, 285, 330, 374 |
| restaurants/route.ts | 21, 25, 28, 31, 32, 125, 126, 133, 192, 193, 201, 243, 244, 253 |  |  | 98, 129, 145, 174, 196, 208, 215, 225 |
| reviews/route.ts | 108, 109 |  |  |  |
| rooms/route.ts | 25, 31, 35, 98, 99, 100, 108, 153, 154, 155, 173, 213, 214, 215, 226 |  |  | 104, 123, 164, 187 |
| setup/route.ts | 26, 62, 68 |  |  |  |
| signup/route.ts | 16, 17, 18, 58, 69, 72, 76, 99, 120, 121, 123 | 63, 92 | 81, 82 | 68 |
| tenants/route.ts | 37, 43, 61, 106, 145, 187 |  |  | 114, 149, 158 |
| tour_requests/route.ts | 84, 85, 87 |  |  |  |
| tours/notify/route.ts | 25, 29, 32, 49, 50, 52 |  |  |  |
| users/me/route.ts | 3 |  |  |  |
| users/route.ts | 64, 65, 67, 78 |  |  | 89 |

## Website client and shared source

Base folder: src

File | Role | Plan | Verification | Payload review
---|---|---|---|---
| app/(auth)/forgot-password/page.tsx |  | 46 |  |  |
| app/(auth)/login/page.tsx | 43, 45, 104, 106 | 126 |  |  |
| app/(auth)/signup/page.tsx | 25, 44, 76, 77, 78, 80, 96, 109, 112, 119, 122, 131, 212, 236, 258, 271, 272, 316, 325, 326, 327, 332, 336, 338, 417, 447 | 327 |  |  |
| app/(site)/agents/page.tsx | 226 | 33, 227, 228 | 38, 196, 208, 411, 438, 439, 447 |  |
| app/(site)/dashboard/agent/page.tsx |  | 36, 118, 133, 281, 282, 294, 299, 312, 426, 437, 474, 529, 533, 558, 654 | 38, 135 |  |
| app/(site)/dashboard/hotel/page.tsx | 180 | 49, 371, 413, 427, 428, 429, 430, 1063, 1065 |  |  |
| app/(site)/dashboard/page.tsx | 63, 199, 209, 378, 429, 432, 489, 498, 518, 533, 534, 536, 540, 544, 553, 560, 677, 894 | 885 | 880 |  |
| app/(site)/hotels/page.tsx |  | 12, 53 |  |  |
| app/(site)/invites/[code]/page.tsx |  | 126 |  |  |
| app/(site)/mubarik/page.tsx | 92 |  |  |  |
| app/(site)/page.tsx | 63 | 61, 62, 63, 67, 68, 116, 164, 189, 190, 195 | 68, 69, 70, 115 |  |
| app/(site)/paymens/page.tsx | 74, 77, 78 | 34, 35, 120, 121, 142, 145, 217, 218 |  |  |
| app/(site)/payment/page.tsx |  | 107, 108, 109, 126, 165, 166, 189, 246, 247, 296, 299, 300, 304, 452, 453, 501 |  |  |
| app/(site)/pricing/page.tsx |  | 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 43, 109, 113, 128, 136, 172, 174, 178, 179, 199, 201, 202, 204, 207, 228, 229, 231 |  |  |
| app/(site)/properties/[slug]/page.tsx |  | 56 | 57 |  |
| app/(site)/properties/page.tsx | 34 | 32, 33, 34, 38, 39, 87, 121, 150 | 39, 40, 41, 86 |  |
| app/(site)/referral/page.tsx |  | 127, 217, 229, 242 |  |  |
| app/(site)/search/page.tsx |  | 45, 60, 61, 166, 268, 320 | 46, 167, 268, 285, 320, 349 |  |
| app/(site)/setup/page.tsx | 57, 111, 143, 158, 164, 193, 218 |  |  |  |
| app/(site)/subscription/page.tsx |  | 16, 21, 68, 69, 78, 86, 88, 121, 128, 131, 132, 137, 153 |  |  |
| app/[role]/page.tsx | 5, 16, 17, 20, 33, 40, 43, 69, 74 |  |  |  |
| app/a/[code]/route.ts | 43 |  |  |  |
| app/admin/add-video/page.tsx | 45 |  |  |  |
| app/admin/dash/notify/page.tsx | 36, 44, 47, 150 | 124 |  |  |
| app/admin/dash/page.tsx |  | 91, 172, 173, 174, 185, 339, 370, 386, 387, 389, 393, 396, 434, 496, 499, 500, 512, 520, 521 | 174, 372 |  |
| app/admin/manage/ads/new/page.tsx | 26 |  |  |  |
| app/admin/manage/ads/page.tsx | 13 |  |  |  |
| app/admin/manage/page.tsx | 12 |  |  |  |
| app/HRHG/page.tsx | 10, 27, 28, 31, 33, 37, 45, 53, 64, 67, 93, 98, 103, 131, 132, 135, 141, 147, 149 |  |  |  |
| app/lib/data copy.ts |  | 75, 76, 88, 131, 212, 215, 299 | 76, 87, 90 |  |
| app/lib/data.ts | 107 | 10, 29, 30, 66, 67, 76, 107, 249 | 67, 75, 77 |  |
| app/lib/plans.ts | 39 | 6, 8, 10, 12, 23, 24, 26, 31, 32, 33, 34, 36, 37, 51, 52, 57, 59, 70, 72, 79, 80, 84, 86, 97, 99, 108, 109, 118, 121, 123, 124, 129, 133, 141, 144, 145, 146, 150, 151, 152, 155, 157, 158, 159, 160, 161, 162, 167, 168, 169 | 13, 60, 73, 87, 100 |  |
| app/lib/questionsData.ts | 22, 268, 269, 271, 272, 276, 277 | 66 |  |  |
| app/lib/supabase.ts | 26 |  |  |  |
| app/main/page.tsx | 17, 59, 97, 155, 212 | 65 |  |  |
| app/test/page.tsx |  | 609 |  |  |
| components/AgentProfileView.tsx |  | 37, 57, 119, 161, 180 | 180, 181, 191, 277, 328 |  |
| components/AgentPropertyManagement.tsx |  | 65, 74, 93, 182, 221, 350, 353, 466 |  |  |
| components/EcosystemCard.tsx.tsx | 5, 10, 24 |  |  |  |
| components/EditAgentProfile.tsx | 2366, 2433, 2540 | 40, 43, 44, 70, 159, 251, 252, 254, 255, 256, 332, 333, 520, 523, 524, 525, 526, 849, 855 | 71, 160, 335, 336, 337, 836, 975, 1630 |  |
| components/HomeUI.tsx |  | 95, 112, 113, 603, 1002, 1074 | 96, 1002, 1038, 1074, 1112 |  |
| components/hotelform.tsx | 71, 72, 133 | 70, 72, 104, 132, 212, 213, 217, 222, 223, 241, 264, 265, 266, 268, 269, 270, 312, 314, 371, 372, 374, 375, 396, 436, 453, 458, 471, 472, 475, 491, 492, 494, 507, 522, 549, 660, 661, 665, 666, 689, 690, 694, 695, 707, 718 |  |  |
| components/proform.tsx |  | 21, 27, 32, 50, 165, 166, 175, 176, 378, 586, 691, 695, 710, 718, 724, 725, 728, 733, 777, 779, 780, 802, 811, 835, 850 |  |  |
| components/resform.tsx |  | 234, 236, 239, 267, 268, 277, 278, 327, 328, 467, 469, 486, 641, 917, 921, 922, 923, 926, 932, 936, 937, 938, 941, 1042, 1158, 1408, 1409, 1410, 1413, 1417, 1418, 1419, 1422, 1486 |  |  |
| components/RestaurantManagement.tsx |  | 723 |  |  |
| components/room.tsx |  | 143, 144, 147, 162, 217, 240, 241, 245, 251, 252, 290, 311, 385, 387, 427, 442, 443, 455, 456, 467, 489, 492, 494, 532, 533, 534, 535, 536, 544, 545, 546, 547, 548, 549, 555, 563, 582, 588, 593, 598, 615, 617, 622, 634, 661, 678, 685, 686, 694, 695, 696, 697, 698, 699, 706, 707, 710, 721, 725, 734, 823, 824, 828, 829, 853, 854, 858, 859, 871, 882, 893, 894 |  |  |
| components/Step1BasicInfo.tsx | 115 |  |  |  |
| components/Step2Questions.tsx | 9, 20, 32, 35, 43 |  |  |  |
| components/Step3Preview.tsx | 13, 19, 41, 42 |  |  |  |
| components/templates/agentstats.tsx |  | 36, 339, 351 |  |  |
| components/templates/HotelClientView.tsx |  | 39, 46, 459, 461, 473 | 40, 459, 473, 475, 801 |  |
| components/templates/HotelsUI.tsx |  | 94, 95, 301, 302, 584, 597, 620, 696, 722, 798, 821 |  |  |
| components/templates/mapui.tsx |  |  | 325 |  |
| components/templates/PropertiesUI.tsx |  | 96, 97, 363, 510, 616 | 95, 616, 631, 632, 666 |  |
| components/templates/PropertyClientView.tsx |  | 30, 78, 83, 84, 323, 324, 325 | 259, 441, 450, 451, 467, 468, 469, 475, 513, 518, 519, 538 |  |
| components/TenantManagement.tsx |  | 43, 47, 61, 65, 96, 161 |  |  |
| types/index copy.ts | 8, 31 | 11, 32, 87, 88, 129, 130 | 33, 84 |  |
| types/index.ts | 9, 32 | 12, 33, 80, 81, 120, 121 | 34, 78 |  |

## Flutter

Base folder: ../../Apps/guriupApp/lib

File | Role | Plan | Verification | Payload review
---|---|---|---|---
| main.dart |  | 14, 75 |  |  |
| src/core/app_translations.dart |  | 200, 257, 299, 403 |  |  |
| src/core/screens/wel.dart |  | 56 |  |  |
| src/core/services/waafi.dart |  | 11, 16, 33, 54 |  |  |
| src/core/services/waafi_sheet.dart |  | 162, 163 |  |  |
| src/features/about/screens/about.dart | 105, 114, 122, 128, 344, 460, 469, 478 | 19, 496, 502, 507 |  |  |
| src/features/admin/screens/add_pro.dart |  | 12, 24, 47, 48, 98, 143, 145, 242, 256, 259, 261, 272, 273, 274, 278, 284, 292, 293, 372, 485, 618, 672, 704, 755, 913, 935, 975, 1074, 1108, 1112, 1148, 1203, 1242, 1243 | 1231 |  |
| src/features/admin/screens/agent_analytics.dart |  | 13, 14, 194, 305, 312, 766, 767 |  |  |
| src/features/admin/screens/agent_dashboard.dart |  | 9, 10, 99, 100, 105, 204, 667, 668, 689, 735 |  |  |
| src/features/admin/screens/agent_property_management.dart |  | 6, 7, 36, 79, 83, 90, 91, 99, 148, 172, 210, 213, 354, 634, 645, 861 |  |  |
| src/features/admin/screens/appconf.dart |  | 15, 16, 17 |  |  |
| src/features/admin/screens/assign_hotel_screen.dart | 44, 141 |  |  |  |
| src/features/admin/screens/bookingman.dart |  | 665, 814, 819, 823, 833, 887, 1007 |  |  |
| src/features/admin/screens/edit_prop.dart |  | 12, 23, 46, 47, 97, 140, 236, 250, 253, 255, 266, 267, 268, 272, 277, 285, 286, 364, 477, 605, 659, 691, 742, 900, 922, 962, 1053, 1087, 1091, 1113, 1168, 1207, 1208 | 1196 |  |
| src/features/admin/screens/hoteladmin.dart | 759, 919, 920 | 21, 23, 42, 43, 72, 73, 109, 110, 111, 151, 161, 162, 165, 403, 419, 420, 720, 725, 760, 762, 763, 841, 846, 854, 858, 861, 862, 863, 866, 872, 875, 932, 938 | 761, 816 |  |
| src/features/admin/screens/maindash.dart | 108, 1051, 1053, 1151, 1152, 1193, 1195, 1196, 1197, 1199, 1201, 1202, 1203, 2920, 2924, 3013 |  |  |  |
| src/features/admin/screens/newdash/add_edit_restaurant.dart |  | 14, 15, 48, 49, 60, 69, 186, 360, 633 |  |  |
| src/features/admin/screens/newdash/add_edit_room.dart |  | 6, 7, 89, 90, 97, 98, 119, 201, 265, 372, 377, 379, 449, 450, 478, 483, 550, 561, 751, 1120 |  |  |
| src/features/admin/screens/newdash/addhotel1.dart | 37, 43, 412, 558, 601, 661, 664, 669, 701 | 8, 9, 22, 38, 39, 43, 253, 264, 404, 413, 414, 415, 416, 417, 423, 426, 495, 518, 522, 556, 604, 612, 616, 705, 721, 722, 723, 811, 823, 904, 1665 | 724 |  |
| src/features/admin/screens/newdash/agent_analytics.dart |  | 11, 24, 64, 201, 223 |  |  |
| src/features/admin/screens/newdash/dash.dart |  | 12, 13, 17, 23, 245, 379 |  |  |
| src/features/admin/screens/newdash/dashcont.dart | 175 |  |  |  |
| src/features/admin/screens/newdash/edithotel1.dart | 40, 46, 340, 508, 580, 582, 585 | 7, 18, 41, 42, 46, 227, 238, 333, 341, 342, 347, 350, 418, 440, 443, 511, 518, 522, 623, 624, 663, 686, 700, 776, 836 |  |  |
| src/features/admin/screens/newdash/hotel_admin_profile.dart | 112 | 113, 114 | 115 |  |
| src/features/admin/screens/newdash/hotel_analytics.dart |  | 10, 11, 15, 16, 21, 22, 32, 33, 34, 35, 38, 39, 95, 105, 117, 1177, 1374 |  |  |
| src/features/admin/screens/newdash/payment.dart |  | 5, 8, 17, 19 |  |  |
| src/features/admin/screens/newdash/plans.dart | 47 | 4, 7, 9, 11, 18, 20, 22, 31, 33, 34, 36, 38, 39, 40, 41, 42, 44, 45, 48, 51, 58, 59, 66, 67, 68, 70, 72, 74, 81, 83, 85, 86, 87, 89, 94, 95, 97, 99, 101, 108, 110, 112, 114 | 12, 23, 75, 88, 102, 115 |  |
| src/features/admin/screens/newdash/premium_lock_widget.dart |  | 3, 150, 171, 173 |  |  |
| src/features/admin/screens/newdash/restaurantman.dart |  | 16 |  |  |
| src/features/admin/screens/newdash/settings.dart | 82, 95 |  |  |  |
| src/features/admin/screens/newdash/subscribe.dart | 83, 86, 95 | 1, 11, 12, 15, 17, 20, 23, 33, 34, 104, 105, 111, 112, 115, 119, 120, 124, 133, 134, 144, 160, 164, 213, 215, 218, 277, 292, 297, 357, 358, 361, 388, 447, 474, 522, 529, 572, 599, 600, 601, 625 |  |  |
| src/features/admin/screens/newdash/subscription_provider.dart |  | 5, 8, 9, 13, 14, 16, 24, 27, 36, 39, 48, 50, 51, 53, 54, 56, 60, 64, 68 |  |  |
| src/features/admin/screens/newdash/subscription_screen.dart |  | 5, 8, 11, 14, 36, 49, 73, 81, 82, 83, 84, 85, 86, 88, 89, 90, 91, 92, 93, 98, 106, 107, 108, 109, 110, 111, 113, 114, 115, 116, 117, 118, 126, 199, 211, 219, 223, 224, 232 |  |  |
| src/features/admin/screens/newdash/users.dart | 359, 360, 362, 363, 371, 374, 382 | 5, 58, 59, 60, 64, 65, 66, 72, 75, 78, 85, 86, 89, 95, 102, 103, 104, 105, 110, 111, 133, 138, 140, 146, 148, 151, 168, 196, 214, 218, 387, 389, 393 |  |  |
| src/features/admin/screens/plans.dart | 47 | 4, 7, 9, 11, 18, 20, 22, 31, 33, 34, 36, 38, 39, 40, 41, 42, 44, 45, 48, 51, 58, 59, 66, 67, 68, 70, 72, 74, 81, 83, 85, 86, 87, 89, 94, 95, 97, 99, 101, 108, 110, 112, 114 | 12, 23, 75, 88, 102, 115 |  |
| src/features/admin/screens/tenantassign.dart |  | 14, 21, 30 |  |  |
| src/features/admin/screens/tenantman.dart |  | 5, 12, 28, 46, 56, 59, 68, 69, 73, 74, 76, 79, 82, 83, 101, 346 |  |  |
| src/features/auth/screens/signup.dart | 68, 300, 358, 382, 391, 397, 679, 681, 683, 801, 811, 812, 815 | 621 |  |  |
| src/features/auth/screens/wrapper.dart |  | 3 |  |  |
| src/features/chat/chat_screen.dart | 33, 111, 155 | 32, 110, 114, 153, 154 |  |  |
| src/features/hotels/discover_reels_screen.dart |  | 607, 636, 648, 719, 741, 767 |  |  |
| src/features/hotels/hotelsmain.dart |  | 78, 278, 313, 314, 452, 872, 874, 1171 |  |  |
| src/features/hotels/hotelview.dart |  | 58, 99, 100, 102, 2841, 2859, 3832 | 101, 484, 1025, 2325, 2333, 2362, 2557, 2700, 2708, 2991, 3058, 3065 |  |
| src/features/hotels/listing_card.dart |  | 71, 102, 118 | 27, 40, 55, 71 |  |
| src/features/hotels/model/feaurednew.dart |  | 38, 40, 57, 74, 184 | 40 |  |
| src/features/hotels/model/room_model.dart |  | 24, 25, 28, 29, 30, 67, 68, 153, 154, 155, 156, 178, 179, 180 |  |  |
| src/features/hotels/models/hotel_card.dart |  | 178, 316, 437, 470, 558 | 316, 558 |  |
| src/features/hotels/models/hotel_filter.dart |  | 288 |  |  |
| src/features/hotels/models/hotel_model.dart |  | 23, 54, 69, 70, 189, 193, 268, 272 | 18, 50, 189, 268 |  |
| src/features/profile/agent.dart |  | 69, 72, 74 | 75, 76 |  |
| src/features/propert/models/filter_model.dart |  | 32 |  |  |
| src/features/propert/models/property_model.dart |  | 23, 24, 83, 104, 105, 148, 156, 157, 159, 166, 258, 301, 302, 355, 389, 390, 435 | 39, 114, 166, 312, 399 |  |
| src/features/propert/provider/notification_provider.dart |  | 18 |  |  |
| src/features/propert/screens/home.dart |  | 974, 975, 976 | 973 |  |
| src/features/propert/screens/main_container.dart | 51, 52, 66, 94, 102, 109, 116, 129, 130, 134, 347, 348, 360, 369, 377, 383, 395, 396, 397, 399, 415, 416, 418, 421, 548, 583, 592, 598, 606, 691, 967 |  |  |  |
| src/features/propert/screens/mappro.dart |  | 9, 10, 202, 203, 661 |  |  |
| src/features/propert/screens/property_detail_screen.dart |  | 113, 116, 119, 1853, 1877, 1883 | 117, 1745, 1803, 1809, 1811, 1812 |  |
| src/features/widgets/featured_properties_screen-no-use.dart |  | 49 |  |  |
| src/features/widgets/latest_property_card.dart |  | 135, 140, 142, 145, 193, 429, 527, 532 | 143 |  |
| src/features/widgets/property_card.dart |  | 136, 141, 142, 145, 152, 169, 174, 241, 247, 252, 396 | 143 |  |

## Firebase Functions and SQL

Base folder: ../../Apps/guriupApp/functions

File | Role | Plan | Verification | Payload review
---|---|---|---|---
| checkout.js |  | 13, 15, 16, 18 |  |  |
| index.js |  | 66, 70, 77, 82, 86, 91, 95, 99, 112, 244, 251, 256, 259, 262, 266, 268, 410, 417, 421, 431, 433, 434, 442, 444, 447 | 82, 86 |  |
| purchase.js |  | 6, 8, 13 |  |  |
| purchase.test.js |  | 4, 21 |  |  |
| waafi.sql | 27, 84, 93 | 3, 4, 5, 7, 16, 24, 27, 28, 59, 76, 77, 78, 79, 81, 83, 84, 86 |  |  |
