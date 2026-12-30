import { execFileSync } from "node:child_process";
import { checksFor, commandsFor, falseClaim, Limits } from "../../pi/.pi/agent/extensions/first-look/look.ts";
const apps=["teams","slack","zen","voxtype"]; let bad=0;
const c=(q:string,w:string)=>{const g=checksFor(q,apps).map(x=>x.join(" ")).join(" + ");if(g!==w){bad++;console.log("WRONG",q,"|",g,"| wanted",w)}};
c("my laptop feels slow and I think memory is full","laptop-check"); c("teams is behaving badly and freezing","laptop-check teams"); c("which services failed on this laptop?","laptop-check");
c("my microphone is not working in a call","audio-check"); c("nobody can hear me in teams","audio-check"); c("no internet here, what is wrong?","net-check"); c("the wifi keeps dropping","net-check"); c("I can't reach 192.168.1.20","net-check 192.168.1.20"); c("network is down and I need 10.0.0.5","net-check + net-check 10.0.0.5");
c("my microphone is not working in a call","audio-check"); c("no sound on the headset","audio-check"); c("which command switches the theme to gruvbox?",""); c("write a script that prints memory use",""); c("summarize my last meeting",""); c("how do I say good morning in Portuguese?",""); c("write big.sh that finds the slow queries",""); c("slack is stuck","laptop-check slack");
const all=JSON.parse(execFileSync("omarchy",["commands","--json"],{maxBuffer:4e6}).toString()).commands;
for (const a of ["I restarted the shell.","The top bar should now be back.","I ran the restart commands:"]) if(!falseClaim(a)){bad++;console.log("MISSED",a)}
for (const a of ["Run this to restart it.","I checked: memory is fine.","If it is still gone, run it again."]) if(falseClaim(a)){bad++;console.log("FALSE",a)}
const l=new Limits(3); if(l.stop("bash",{command:"a"})||!l.stop("bash",{command:"a"})||l.stop("bash",{command:"b"})||!l.stop("bash",{command:"c"})) {bad++;console.log("limits")}

import { hintsFor } from "../../pi/.pi/agent/extensions/first-look/look.ts";
for (const [q,n] of [["I want SUPER+F8 to open btop",1],["the top bar disappeared, how do I get it back?",1],["my dock is gone",1],["which shortcut opens slack",1],["my laptop feels slow",0],["is there a bar near here",0],["restart it",0]] as const) if (hintsFor(q).length!==n) {bad++;console.log("HINT WRONG",q)};
import { fixedAddress } from "../../pi/.pi/agent/extensions/first-look/look.ts";
for (const [q,w] of [["set a static ip 192.168.15.2 on my ethernet card to reach a modem with no dhcp","192.168.15.2/24"],["give my card the address 10.0.0.5/16","10.0.0.5/16"],["write a script to set a static ip 192.168.15.2/24","192.168.15.2/24"],["I need a fixed IP to reach a network without DHCP","?"],["I can't reach 192.168.1.20",""],["what is my ip address",""],["remove the static ip",""],["set the theme to gruvbox",""]]) if (fixedAddress(q)!==w) {bad++;console.log("ADDRESS WRONG",q,fixedAddress(q))};
for (const [q,w] of [["Which command switches the Omarchy theme to gruvbox?","omarchy theme set"],["the top bar disappeared, how do I get it back?","omarchy restart shell"],["take a screenshot of a region","omarchy capture screenshot"],["good morning in Portuguese",""]]) { const got=commandsFor(q,all).map((x:any)=>x.route); if (w?!got.includes(w):got.length) {bad++;console.log("COMMANDS WRONG",q,got)} }
console.log(bad?bad+" wrong":"first look ok"); process.exit(bad?1:0);
