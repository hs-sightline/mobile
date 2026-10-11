const {withAndroidManifest,withDangerousMod}=require('@expo/config-plugins');
const fs=require('fs');const path=require('path');
module.exports=config=>{
 config=withAndroidManifest(config,c=>{const app=c.modResults.manifest.application[0].$;app['android:allowBackup']='false';app['android:networkSecurityConfig']='@xml/network_security_config';return c;});
 return withDangerousMod(config,['android',async c=>{const dir=path.join(c.modRequest.platformProjectRoot,'app/src/main/res/xml');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'network_security_config.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain>10.0.2.2</domain><domain>127.0.0.1</domain><domain>localhost</domain></domain-config></network-security-config>\n');return c;}]);
};
