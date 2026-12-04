"""Validate the upload artifact using Google's bundletool and inspect native ELF alignment."""
import hashlib,json,os,re,struct,subprocess,sys,zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
root=Path(__file__).resolve().parents[1]
path=Path(sys.argv[1]) if len(sys.argv)>1 else root/'artifacts/claribuddy-1.0.0-v2.aab'
java=Path(os.environ.get('JAVA_HOME','/Applications/Android Studio.app/Contents/jbr/Contents/Home'))/'bin'
tool=Path(os.environ.get('BUNDLETOOL_JAR','/tmp/claribuddy-bundletool.jar'))
subprocess.run([str(java/'java'),'-jar',str(tool),'validate','--bundle='+str(path)],check=True,capture_output=True)
manifest=subprocess.check_output([str(java/'java'),'-jar',str(tool),'dump','manifest','--bundle='+str(path)],text=True)
m=ET.fromstring(manifest);android='{http://schemas.android.com/apk/res/android}'
assert m.attrib['package']=='com.claribuddy'
assert int(m.find('uses-sdk').attrib[android+'targetSdkVersion'])>=36
application=m.find('application');assert application.attrib.get(android+'debuggable','false')=='false'
assert application.attrib[android+'allowBackup']=='false'
assert application.attrib[android+'usesCleartextTraffic']=='false'
permissions=[p.attrib[android+'name'] for p in m.findall('uses-permission')]
for permission in ['CAMERA','RECORD_AUDIO']:assert 'android.permission.'+permission in permissions,permission
for permission in ['READ_PHONE_STATE','BLUETOOTH_CONNECT','READ_MEDIA_IMAGES','READ_MEDIA_VIDEO','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','FOREGROUND_SERVICE_MICROPHONE','SYSTEM_ALERT_WINDOW','USE_EXACT_ALARM']:
 assert 'android.permission.'+permission not in permissions,permission
signed=subprocess.run([str(java/'jarsigner'),'-J-Duser.language=en','-verify',str(path)],capture_output=True,text=True)
assert signed.returncode==0 and 'jar verified' in signed.stdout.lower(),'AAB signature validation failed'
certificate=subprocess.check_output([str(java/'keytool'),'-J-Duser.language=en','-printcert','-jarfile',str(path)],text=True)
assert 'CN=Android Debug' not in certificate,'Debug signing key is not suitable for upload'
checked=[]
with zipfile.ZipFile(path) as z:
 assert any(p.startswith('META-INF/') and p.endswith(('.RSA','.EC','.DSA')) for p in z.namelist()),'Missing signing certificate'
 for name in z.namelist():
  if name.endswith('.so') and ('/arm64-v8a/' in name or '/x86_64/' in name):
   b=z.read(name);assert b[:4]==b'\x7fELF' and b[4]==2,name
   order='<' if b[5]==1 else '>';phoff=struct.unpack_from(order+'Q',b,32)[0];size,count=struct.unpack_from(order+'HH',b,54)
   loads=[struct.unpack_from(order+'Q',b,phoff+i*size+48)[0] for i in range(count) if struct.unpack_from(order+'I',b,phoff+i*size)[0]==1]
   assert loads and min(loads)>=16384,'16KB ELF alignment: '+name
   checked.append(name)
  if name.endswith(('.bundle','.hbc','.json','.xml','.js')):
   assert not re.search(rb'sk-ant-(?:usr|api)[-_][A-Za-z0-9_-]{20,}',z.read(name)),'Embedded private API key found'
assert any('/arm64-v8a/' in name for name in checked),'Missing ARM64 native libraries'
report={'artifact':path.name,'package':m.attrib['package'],'versionCode':m.attrib[android+'versionCode'],'targetSdk':m.find('uses-sdk').attrib[android+'targetSdkVersion'],'signed':True,'debuggable':False,'native64BitLibrariesChecked':len(checked),'native16KBElfAlignment':True,'permissions':permissions,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
report_path=path.with_suffix('.verification.json');report_path.write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
