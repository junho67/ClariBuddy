"""Build an upload-signed AAB without copying credentials into source or logs."""
import json, os, secrets, subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
if json.loads((root/'app.json').read_text()).get('expo',{}).get('extra',{}).get('eas',{}).get('projectId'):
 raise SystemExit('This app uses EAS-managed upload signing. Build with EAS or first configure the same existing key locally; do not create a second key.')
java=Path(os.environ.get('JAVA_HOME','/Applications/Android Studio.app/Contents/jbr/Contents/Home'))
sdk=Path(os.environ.get('ANDROID_HOME','/Users/dongyoung/Library/Android/sdk'))
if not (java/'bin/java').exists() or not (sdk/'platforms/android-36').exists():
 raise SystemExit('Install a compatible JDK and Android SDK 36 first.')
private=root/'credentials';private.mkdir(mode=0o700,exist_ok=True);private.chmod(0o700)
settings=private/'android-upload.json';keystore=private/'claribuddy-upload.p12'
if settings.exists()!=keystore.exists():raise SystemExit('Incomplete upload credentials. Restore the original credential pair; do not regenerate.')
if settings.exists():
 value=json.loads(settings.read_text());password=value['password']
else:
 password=secrets.token_urlsafe(36)
 env={**os.environ,'CLARIBUDDY_STORE_PASSWORD':password}
 proc=subprocess.run([str(java/'bin/keytool'),'-genkeypair','-keystore',str(keystore),'-storetype','PKCS12','-storepass:env','CLARIBUDDY_STORE_PASSWORD','-alias','claribuddy-upload','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=ClariBuddy Upload, O=ClariBuddy, C=KR'],env=env,capture_output=True,text=True)
 if proc.returncode:raise SystemExit('Upload key creation failed; no credentials were printed.')
 keystore.chmod(0o600)
 fd=os.open(settings,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump({'password':password,'alias':'claribuddy-upload'},f)
env={**os.environ,'JAVA_HOME':str(java),'ANDROID_HOME':str(sdk),'ANDROID_SDK_ROOT':str(sdk),'CLARIBUDDY_KEYSTORE_FILE':str(keystore),'CLARIBUDDY_STORE_PASSWORD':password,'ANDROID_PACKAGE_NAME':'com.claribuddy','EXPO_PUBLIC_API_URL':'https://13.54.221.243','EXPO_PUBLIC_SUPPORT_EMAIL':'rchoi2029@gmail.com','EXPO_PUBLIC_OPERATOR_NAME':'최찬석','CLARIBUDDY_RELEASE':'1','CLARIBUDDY_TARGET_PLATFORM':'android'}
env['PATH']=str(java/'bin')+os.pathsep+env.get('PATH','')
subprocess.run(['npx','expo','prebuild','--platform','android','--no-install'],cwd=root,env=env,check=True)
subprocess.run([str(root/'android/gradlew'),'bundleRelease','--no-daemon','--max-workers','4'],cwd=root/'android',env=env,check=True)
artifact=root/'android/app/build/outputs/bundle/release/app-release.aab'
if not artifact.exists():raise SystemExit('AAB output missing.')
out=root/'artifacts';out.mkdir(exist_ok=True)
target=out/'claribuddy-1.0.0-v1.aab';target.write_bytes(artifact.read_bytes())
print('Upload-signed Android App Bundle created: '+str(target))
