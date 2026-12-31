import { randomInt } from "node:crypto";
import { type Task, skills } from "./model";
const bank: Record<string, string[][]> = {
  Listening: [
    [
      "Huwag bumaba sa unang kanto. Pagkalampas ng tulay, bumaba sa tapat ng botika.",
      "Do not get off at the first corner. After the bridge, get off across from the pharmacy.",
    ],
    [
      "Sa Biyernes na ang pulong, hindi sa Huwebes. Alas dos pa rin ng hapon.",
      "The meeting moves from Thursday to Friday. It is still at two in the afternoon.",
    ],
    [
      "Sa likod ng paaralan ang pasukan. Sarado ang pintuan sa harap hanggang bukas.",
      "Use the entrance behind the school. The front door is closed until tomorrow.",
    ],
    [
      "Dalawang tinapay lang ang bilhin mo. May gatas pa tayo sa bahay.",
      "Please buy just two loaves of bread. We still have milk at home.",
    ],
  ],
  Speaking: [
    [
      "Ipaliwanag sa isang bisita kung paano pumunta sa pinakamalapit na palengke.",
      "Tell a visitor how to reach a nearby market.",
    ],
    [
      "May naantalang biyahe. Ipaliwanag ang pagbabago sa kaibigan at pagkatapos sa isang pasahero.",
      "A trip is delayed. Explain the change to a friend and then to a passenger.",
    ],
    [
      "Ilarawan kung paano ihanda ang paborito mong meryenda.",
      "Describe how to prepare your favorite snack.",
    ],
    [
      "Magalang na humiling ng ibang oras para sa isang pulong at ipaliwanag kung bakit.",
      "Politely request a new meeting time and explain why.",
    ],
  ],
  Reading: [
    [
      "“Sa Sabado lang libre ang pasukan para sa mga bata.” Sino ang makakapasok nang libre at kailan?",
      "“Only children enter free on Saturday.” Who benefits and when?",
    ],
    [
      "“Kung umulan, sa bulwagan tayo. Kung hindi, sa parke.” Saan magkikita kapag maaraw?",
      "“If it rains, meet in the hall. Otherwise, go to the park.” Where do you meet on a sunny day?",
    ],
    [
      "“Hanggang alas tres lang ang pagtanggap ng mga kahilingan. Bukas na ang mga mahuhuli.” Ano ang mangyayari kung alas kuwatro ka dumating?",
      "“Requests close at three. Late arrivals must return tomorrow.” What happens if you arrive at four?",
    ],
    [
      "“Bawal pumasok maliban sa mga may tiket.” Ano ang kailangan para makapasok?",
      "“Entry is prohibited unless you hold a ticket.” Explain the exception.",
    ],
  ],
  Writing: [
    [
      "Gawing malinaw at magalang para sa isang kliyente ang “Hintay ka. Bukas pa yan.”",
      "Rewrite “Just wait. It will be tomorrow.” as a courteous customer update.",
    ],
    [
      "Iwasto ang “Pumunta siya nang tindahan para bumili ng tinapay” at ipaliwanag ang pagbabago.",
      "Correct “She go to the shop yesterday for bread” and explain the change.",
    ],
    [
      "Sumulat ng paalala tungkol sa pulong na inilipat mula Lunes patungong Miyerkules.",
      "Write a reminder about a meeting moved from Monday to Wednesday.",
    ],
    [
      "Sabihin sa isang bisita na sarado ang museo ngayong araw ngunit bukas ito bukas ng umaga.",
      "Tell a visitor the museum is closed today and will reopen tomorrow morning.",
    ],
  ],
};
export function draw<T>(items: T[], n: number) {
  const pool = items.slice();
  return Array.from(
    { length: n },
    () => pool.splice(randomInt(pool.length), 1)[0],
  );
}
export function skillTasks(
  language: string,
  track: string,
  previous: Task[],
): Task[] {
  const index = ["tagalog", "english"].indexOf(language.toLowerCase());
  if (index < 0 || !skills.some((s) => s === track)) return [];
  const tasks = bank[track].map((row) =>
    track === "Listening"
      ? {
          listen: row[index],
          prompt: index
            ? "Summarize the message and include all key details."
            : "Ibuod ang mensahe at isama ang mahahalagang detalye.",
        }
      : { prompt: row[index] },
  );
  const fresh = tasks.filter(
    (t) =>
      !previous.some(
        (p) => (p.listen || p.prompt) === ("listen" in t ? t.listen : t.prompt),
      ),
  );
  return draw(fresh.length >= 2 ? fresh : tasks, 2);
}
