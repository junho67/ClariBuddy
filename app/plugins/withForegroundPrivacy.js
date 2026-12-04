const {withInfoPlist,withAndroidManifest,withAppBuildGradle,withBaseMod}=require('expo/config-plugins');
module.exports=config=>{
 // Practice reminders are local; no remote push token is requested.
 config=withBaseMod(config,{platform:'ios',mod:'entitlements',isProvider:false,
  async action({modRequest:{nextMod,...modRequest},...mod}){
   const result=await nextMod({...mod,modRequest});
   delete result.modResults['aps-environment'];
   result.ios.entitlements=result.modResults;
   return result;
  }
 });
 config=withAppBuildGradle(config,mod=>{
  const marker='// ClariBuddy local upload signing (credentials are environment-only)';
  if(!mod.modResults.contents.includes(marker))mod.modResults.contents+=`\n${marker}
if (System.getenv("CLARIBUDDY_KEYSTORE_FILE")) {
    android {
        signingConfigs {
            claribuddyUpload {
                storeFile file(System.getenv("CLARIBUDDY_KEYSTORE_FILE"))
                storePassword System.getenv("CLARIBUDDY_STORE_PASSWORD")
                keyAlias "claribuddy-upload"
                keyPassword System.getenv("CLARIBUDDY_STORE_PASSWORD")
            }
        }
        buildTypes { release { signingConfig signingConfigs.claribuddyUpload } }
    }
}
`;
  return mod;
 });
 config=withAndroidManifest(config,mod=>{
  const app=mod.modResults.manifest.application?.[0];
  if(app){app.$['android:usesCleartextTraffic']='false';app.$['android:allowBackup']='false';}
  return mod;
 });
 return withInfoPlist(config,mod=>{
 const modes=mod.modResults.UIBackgroundModes;
 if(Array.isArray(modes)){const next=modes.filter(mode=>mode!=='audio');if(next.length)mod.modResults.UIBackgroundModes=next;else delete mod.modResults.UIBackgroundModes;}
 // We use the system picker; the app never writes to the user's photo library.
 delete mod.modResults.NSPhotoLibraryAddUsageDescription;
 return mod;
 });
};
